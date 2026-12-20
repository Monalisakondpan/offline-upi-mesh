package com.demo.upimesh.model;

import java.util.List;

/** One page of search results, with enough totals to draw a pager. */
public record TransactionPage(List<TransactionSummary> items, int page, int size, long totalItems, int totalPages) {}
