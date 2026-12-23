package com.demo.upimesh.model;

import java.math.BigDecimal;
import java.time.Instant;

/** Finished payments in one minute (UTC), by outcome, and the money settled in it. */
public record ActivityBucket(Instant minute, long settled, long rejected, long failed, BigDecimal settledAmount) {}
