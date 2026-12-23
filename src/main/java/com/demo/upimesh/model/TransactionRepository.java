package com.demo.upimesh.model;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface TransactionRepository extends JpaRepository<Transaction, Long>, JpaSpecificationExecutor<Transaction> {
    List<Transaction> findTop20ByOrderByIdDesc();

    /**
     * SELECT ... FOR UPDATE on the transaction row: two workers that received
     * the same queue message (at-least-once delivery) settle it one after the
     * other, and the second one sees it is already final.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select t from Transaction t where t.id = :id")
    Optional<Transaction> lockById(@Param("id") long id);

    Optional<Transaction> findByPacketHash(String packetHash);

    /**
     * Unfinished payments older than {@code before} that nothing will ever finish:
     * no outbox entry to re-send (the relay and rescue jobs only see those).
     */
    @Query("""
            select t.id from Transaction t
            where t.status in (com.demo.upimesh.model.TransactionStatus.RECEIVED,
                               com.demo.upimesh.model.TransactionStatus.DECRYPTED)
              and t.receivedAt < :before
              and not exists (select 1 from OutboxEntry o where o.transactionId = t.id)
            order by t.id""")
    List<Long> findAbandoned(@Param("before") java.time.Instant before, org.springframework.data.domain.Limit limit);

    /** [status, count] rows: how many payments are in each state. */
    @Query("select t.status, count(t) from Transaction t group by t.status")
    List<Object[]> countGroupedByStatus();

    boolean existsByPacketHash(String packetHash);

    /**
     * [minute, status, count, amount] rows for finished payments received since
     * {@code since}. The status list plus the time range is what the V4
     * (status, received_at) index serves: one range scan per status.
     */
    @Query(value = """
            SELECT date_trunc('minute', received_at) AS bucket, status, COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total
            FROM transactions
            WHERE status IN ('SETTLED', 'REJECTED', 'FAILED') AND received_at >= :since
            GROUP BY date_trunc('minute', received_at), status""", nativeQuery = true)
    List<Object[]> activitySince(@Param("since") java.time.Instant since);

    /**
     * A user's latest payments, sent or received. PostgreSQL answers this with
     * the two (vpa, received_at DESC) indexes from V4, combined.
     */
    @Query("""
            select t from Transaction t
            where t.senderVpa = :vpa or t.receiverVpa = :vpa
            order by t.receivedAt desc
            limit 20""")
    List<Transaction> findLatestInvolving(@Param("vpa") String vpa);
}
