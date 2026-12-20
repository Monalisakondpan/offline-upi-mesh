package com.demo.upimesh.model;

import java.util.Set;

/**
 * Filters for a transaction search.
 *
 * @param statuses  only these states; empty means any
 * @param direction for a user: payments they sent, received, or both
 * @param text      part of the other party's UPI ID, or an exact transaction id
 * @param page      0-based page number
 * @param size      rows per page, 1 to {@value #MAX_SIZE}
 */
public record TransactionSearch(Set<TransactionStatus> statuses, Direction direction, String text, int page, int size) {

    public static final int MAX_SIZE = 50;

    public enum Direction { ALL, SENT, RECEIVED }
}
