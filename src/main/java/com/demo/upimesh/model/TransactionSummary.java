package com.demo.upimesh.model;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * One row of a transaction list: everything a list shows, without the audit
 * history, so a page of 20 is one query instead of 21.
 */
public record TransactionSummary(
        Long id,
        TransactionStatus status,
        String failureReason,
        String senderVpa,
        String receiverVpa,
        BigDecimal amount,
        Instant signedAt,
        Instant receivedAt,
        Instant completedAt,
        int hopCount) {

    public static TransactionSummary from(Transaction tx) {
        return new TransactionSummary(tx.getId(), tx.getStatus(), tx.getFailureReason(),
                tx.getSenderVpa(), tx.getReceiverVpa(), tx.getAmount(),
                tx.getSignedAt(), tx.getReceivedAt(), tx.getCompletedAt(), tx.getHopCount());
    }
}
