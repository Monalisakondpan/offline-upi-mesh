package com.demo.upimesh.controller;

import com.demo.upimesh.model.TransactionPage;
import com.demo.upimesh.model.TransactionSearch;
import com.demo.upimesh.model.TransactionStatus;
import com.demo.upimesh.model.TransactionView;
import com.demo.upimesh.security.CurrentUser;
import com.demo.upimesh.service.LedgerService;
import com.demo.upimesh.service.ReceiptService;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@RestController
@RequestMapping("/api/transactions")
public class TransactionController {

    private final LedgerService ledger;
    private final ReceiptService receipts;

    public TransactionController(LedgerService ledger, ReceiptService receipts) {
        this.ledger = ledger;
        this.receipts = receipts;
    }

    /** ADMIN: the latest 20 of everyone's. USER: their own latest 20, sent or received. */
    @GetMapping
    public List<TransactionView> list(@AuthenticationPrincipal Jwt jwt) {
        CurrentUser me = CurrentUser.from(jwt);
        return me.isAdmin() ? ledger.recent() : ledger.recentFor(me.vpa());
    }

    /**
     * Search with filters and pages, newest first. A USER searches only their own
     * payments; an ADMIN searches everyone's (direction is ignored for an admin).
     *
     * @param status    comma-separated states, e.g. {@code RECEIVED,DECRYPTED}; empty for any
     * @param direction ALL, SENT or RECEIVED
     * @param q         part of a UPI ID, or a transaction id
     */
    @GetMapping("/search")
    public ResponseEntity<?> search(@RequestParam(defaultValue = "") String status,
                                    @RequestParam(defaultValue = "ALL") String direction,
                                    @RequestParam(defaultValue = "") String q,
                                    @RequestParam(defaultValue = "0") int page,
                                    @RequestParam(defaultValue = "20") int size,
                                    @AuthenticationPrincipal Jwt jwt) {
        Set<TransactionStatus> statuses = EnumSet.noneOf(TransactionStatus.class);
        TransactionSearch.Direction dir;
        try {
            for (String s : status.split(",")) {
                if (!s.isBlank()) statuses.add(TransactionStatus.valueOf(s.trim().toUpperCase(Locale.ROOT)));
            }
            dir = TransactionSearch.Direction.valueOf(direction.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            return invalid("status must be any of " + List.of(TransactionStatus.values())
                    + " and direction one of " + List.of(TransactionSearch.Direction.values()) + ".");
        }
        if (page < 0 || size < 1 || size > TransactionSearch.MAX_SIZE) {
            return invalid("page must be 0 or more and size between 1 and " + TransactionSearch.MAX_SIZE + ".");
        }
        if (q.length() > 100) {
            return invalid("q must be at most 100 characters.");
        }
        CurrentUser me = CurrentUser.from(jwt);
        TransactionPage result = ledger.search(me.isAdmin() ? null : me.vpa(),
                new TransactionSearch(statuses, dir, q, page, size));
        return ResponseEntity.ok(result);
    }

    private static ResponseEntity<Map<String, String>> invalid(String message) {
        return ResponseEntity.badRequest().body(Map.of("error", "invalid_filter", "message", message));
    }

    /**
     * A user asking for someone else's transaction gets 404, not 403, so ids
     * cannot be probed to learn which transactions exist.
     */
    @GetMapping("/{id}")
    public ResponseEntity<TransactionView> get(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.of(visible(id, CurrentUser.from(jwt)));
    }

    /** The same transaction as a PDF receipt, with the same access rule (404 if not yours). */
    @GetMapping("/{id}/receipt")
    public ResponseEntity<byte[]> receipt(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
        return visible(id, CurrentUser.from(jwt))
                .map(tx -> ResponseEntity.ok()
                        .contentType(MediaType.APPLICATION_PDF)
                        .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                                .filename(ReceiptService.fileName(tx)).build().toString())
                        .header(HttpHeaders.CACHE_CONTROL, "no-store")
                        .body(receipts.render(tx)))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    /** ADMIN sees every transaction; a USER only those they sent or received. */
    private Optional<TransactionView> visible(long id, CurrentUser me) {
        return ledger.find(id).filter(tx -> me.isAdmin()
                || (me.vpa() != null && (me.vpa().equals(tx.senderVpa()) || me.vpa().equals(tx.receiverVpa()))));
    }
}
