package com.demo.upimesh.service;

import com.demo.upimesh.model.ActivityBucket;
import com.demo.upimesh.model.OutboxEntry;
import com.demo.upimesh.model.OutboxRepository;
import com.demo.upimesh.model.PaymentInstruction;
import com.demo.upimesh.model.Transaction;
import com.demo.upimesh.model.TransactionRepository;
import com.demo.upimesh.model.TransactionStatus;
import com.demo.upimesh.model.TransactionPage;
import com.demo.upimesh.model.TransactionSearch;
import com.demo.upimesh.model.TransactionSummary;
import com.demo.upimesh.model.TransactionView;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Map;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

/**
 * Persists every state change of a transaction. Each method is its own short
 * database transaction, so progress survives a crash part-way through the
 * pipeline and can be resumed on the next delivery of the same packet.
 */
@Service
public class LedgerService {

    private final TransactionRepository transactions;
    private final OutboxRepository outbox;

    public LedgerService(TransactionRepository transactions, OutboxRepository outbox) {
        this.transactions = transactions;
        this.outbox = outbox;
    }

    /** The encrypted packet of an accepted payment, from the outbox. */
    @Transactional(readOnly = true)
    public Optional<String> ciphertextOf(long txId) {
        return outbox.findById(txId).map(OutboxEntry::getCiphertext);
    }

    @Transactional(readOnly = true)
    public Optional<Transaction> entity(long txId) {
        return transactions.findById(txId);
    }

    /**
     * Start processing a packet, or pick up where an earlier attempt stopped.
     *
     * @return the transaction id to continue with, or empty if this packet
     *         already reached a final state (it is a duplicate / replay).
     * @throws org.springframework.dao.DataIntegrityViolationException if another
     *         server instance inserted the same packet at the same moment.
     */
    @Transactional
    public Optional<Long> openOrResume(String packetHash, String bridgeNodeId, int hopCount) {
        Optional<Transaction> existing = transactions.findByPacketHash(packetHash);
        if (existing.isPresent()) {
            Transaction tx = existing.get();
            return tx.getStatus().isFinal() ? Optional.empty() : Optional.of(tx.getId());
        }
        Transaction created = transactions.saveAndFlush(
                Transaction.received(packetHash, bridgeNodeId, hopCount));
        return Optional.of(created.getId());
    }

    /**
     * Queue mode: record the packet (RECEIVED) and its outbox entry in ONE
     * database transaction. Either both exist or neither does.
     *
     * @return the new transaction id, or empty if this packet was seen before
     *         (in any state: an unfinished one is already in the pipeline).
     * @throws org.springframework.dao.DataIntegrityViolationException if another
     *         instance inserted the same packet at the same moment.
     */
    @Transactional
    public Optional<Long> acceptWithOutbox(String packetHash, String bridgeNodeId, int hopCount, String ciphertext) {
        if (transactions.existsByPacketHash(packetHash)) {
            return Optional.empty();
        }
        Transaction created = transactions.saveAndFlush(Transaction.received(packetHash, bridgeNodeId, hopCount));
        outbox.save(new OutboxEntry(created.getId(), ciphertext));
        return Optional.of(created.getId());
    }

    /** RECEIVED -> DECRYPTED. A no-op if a previous attempt already got this far. */
    @Transactional
    public void markDecrypted(long txId, PaymentInstruction instruction) {
        Transaction tx = load(txId);
        if (tx.getStatus() == TransactionStatus.RECEIVED) {
            tx.markDecrypted(instruction);
        }
    }

    /** -> FAILED. A no-op if the transaction already finished (duplicate delivery). */
    @Transactional
    public void markFailed(long txId, String reason) {
        Transaction tx = load(txId);
        if (!tx.getStatus().isFinal()) {
            tx.transitionTo(TransactionStatus.FAILED, reason);
        }
    }

    @Transactional(readOnly = true)
    public List<TransactionView> recent() {
        return transactions.findTop20ByOrderByIdDesc().stream().map(TransactionView::from).toList();
    }

    /** A user's latest 20 transactions, sent or received. */
    @Transactional(readOnly = true)
    public List<TransactionView> recentFor(String vpa) {
        return transactions.findLatestInvolving(vpa).stream().map(TransactionView::from).toList();
    }

    /**
     * A filtered, paged list, newest first. {@code vpa} limits it to one user's
     * payments (null for an admin, who sees everyone's). The user filter and the
     * newest-first order are what the (vpa, received_at DESC) indexes from V4 serve.
     */
    @Transactional(readOnly = true)
    public TransactionPage search(String vpa, TransactionSearch s) {
        Specification<Transaction> spec = (root, query, cb) -> {
            List<Predicate> where = new ArrayList<>();
            if (vpa != null) {
                where.add(switch (s.direction()) {
                    case SENT -> cb.equal(root.get("senderVpa"), vpa);
                    case RECEIVED -> cb.equal(root.get("receiverVpa"), vpa);
                    case ALL -> cb.or(cb.equal(root.get("senderVpa"), vpa), cb.equal(root.get("receiverVpa"), vpa));
                });
            }
            if (!s.statuses().isEmpty()) {
                where.add(root.get("status").in(s.statuses()));
            }
            String text = s.text() == null ? "" : s.text().trim().toLowerCase(Locale.ROOT);
            if (!text.isEmpty()) {
                String like = "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
                List<Predicate> any = new ArrayList<>(List.of(
                        cb.like(cb.lower(root.get("senderVpa")), like, '\\'),
                        cb.like(cb.lower(root.get("receiverVpa")), like, '\\')));
                if (text.matches("\\d{1,18}")) {
                    any.add(cb.equal(root.get("id"), Long.parseLong(text)));
                }
                where.add(cb.or(any.toArray(Predicate[]::new)));
            }
            return cb.and(where.toArray(Predicate[]::new));
        };
        PageRequest pageRequest = PageRequest.of(s.page(), s.size(),
                Sort.by(Sort.Order.desc("receivedAt"), Sort.Order.desc("id")));
        Page<Transaction> page = transactions.findAll(spec, pageRequest);
        return new TransactionPage(page.map(TransactionSummary::from).getContent(),
                s.page(), s.size(), page.getTotalElements(), page.getTotalPages());
    }

    /**
     * Finished payments per minute over the last {@code minutes} minutes, oldest
     * first, with empty minutes included so a chart has no gaps.
     */
    @Transactional(readOnly = true)
    public List<ActivityBucket> activity(int minutes) {
        Instant now = Instant.now().truncatedTo(ChronoUnit.MINUTES);
        Instant since = now.minus(minutes - 1L, ChronoUnit.MINUTES);
        Map<Instant, long[]> counts = new HashMap<>();
        Map<Instant, BigDecimal> settledAmount = new HashMap<>();
        for (Object[] row : transactions.activitySince(since)) {
            Instant minute = toInstant(row[0]);
            long[] c = counts.computeIfAbsent(minute, m -> new long[3]);
            long n = ((Number) row[2]).longValue();
            switch (TransactionStatus.valueOf((String) row[1])) {
                case SETTLED -> {
                    c[0] += n;
                    settledAmount.merge(minute, new BigDecimal(row[3].toString()), BigDecimal::add);
                }
                case REJECTED -> c[1] += n;
                default -> c[2] += n;
            }
        }
        List<ActivityBucket> out = new ArrayList<>(minutes);
        for (Instant m = since; !m.isAfter(now); m = m.plus(1, ChronoUnit.MINUTES)) {
            long[] c = counts.getOrDefault(m, new long[3]);
            out.add(new ActivityBucket(m, c[0], c[1], c[2], settledAmount.getOrDefault(m, BigDecimal.ZERO)));
        }
        return out;
    }

    /** Native queries return the minute as whichever JDBC type the database uses. */
    private static Instant toInstant(Object value) {
        return switch (value) {
            case Instant i -> i;
            case OffsetDateTime o -> o.toInstant();
            case java.sql.Timestamp t -> t.toInstant();
            case java.time.ZonedDateTime z -> z.toInstant();
            case java.time.LocalDateTime l -> l.toInstant(java.time.ZoneOffset.UTC);
            default -> throw new IllegalStateException("Unexpected minute type " + value.getClass());
        };
    }

    /** Has this packet reached the backend (in any state)? */
    @Transactional(readOnly = true)
    public boolean isRecorded(String packetHash) {
        return transactions.existsByPacketHash(packetHash);
    }

    @Transactional(readOnly = true)
    public Optional<TransactionView> find(long txId) {
        return transactions.findById(txId).map(TransactionView::from);
    }

    private Transaction load(long txId) {
        return transactions.findById(txId)
                .orElseThrow(() -> new IllegalStateException("Transaction " + txId + " not found"));
    }
}
