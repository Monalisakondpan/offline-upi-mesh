package com.demo.upimesh.service;

import com.demo.upimesh.model.Account;
import com.demo.upimesh.model.AccountRepository;
import com.demo.upimesh.model.TransactionStatus;
import com.demo.upimesh.model.TransactionView;
import org.openpdf.text.Chunk;
import org.openpdf.text.Document;
import org.openpdf.text.DocumentException;
import org.openpdf.text.Element;
import org.openpdf.text.Font;
import org.openpdf.text.PageSize;
import org.openpdf.text.Paragraph;
import org.openpdf.text.Phrase;
import org.openpdf.text.Rectangle;
import org.openpdf.text.pdf.PdfPCell;
import org.openpdf.text.pdf.PdfPTable;
import org.openpdf.text.pdf.PdfWriter;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * A payment receipt as a one-page PDF (OpenPDF). Built on the server so it
 * shows the bank's own record, and only after the caller's access to the
 * transaction has been checked (TransactionController).
 *
 * The built-in PDF fonts have no rupee sign, so amounts read "INR 1,250.00".
 * Times are shown in India Standard Time, as a UPI receipt would.
 */
@Service
public class ReceiptService {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final DateTimeFormatter WHEN =
            DateTimeFormatter.ofPattern("d MMM yyyy, hh:mm:ss a 'IST'", Locale.ENGLISH).withZone(IST);

    private static final Color INK = new Color(0x1E, 0x1B, 0x2E);
    private static final Color MUTED = new Color(0x5F, 0x5A, 0x72);
    private static final Color LINE = new Color(0xDD, 0xD9, 0xE6);
    private static final Color OK = new Color(0x1B, 0x6E, 0x3A);
    private static final Color BAD = new Color(0xA3, 0x1F, 0x2D);
    private static final Color PENDING = new Color(0x8A, 0x5A, 0x00);

    private final AccountRepository accounts;

    public ReceiptService(AccountRepository accounts) {
        this.accounts = accounts;
    }

    public static String fileName(TransactionView tx) {
        return "upi-receipt-" + tx.id() + ".pdf";
    }

    @Transactional(readOnly = true)
    public byte[] render(TransactionView tx) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A5, 36, 36, 36, 36);
        try {
            PdfWriter.getInstance(doc, out);
            doc.addTitle("Payment receipt #" + tx.id());
            doc.addCreator("UPI Offline Mesh (demo)");
            doc.open();

            doc.add(new Paragraph("UPI OFFLINE MESH  ·  DEMO", font(8, Font.BOLD, MUTED)));
            Paragraph title = new Paragraph("Payment receipt", font(20, Font.BOLD, INK));
            title.setSpacingAfter(14);
            doc.add(title);

            doc.add(new Paragraph(inr(tx.amount()), font(26, Font.BOLD, INK)));
            Paragraph status = new Paragraph(headline(tx.status()), font(11, Font.BOLD, colour(tx.status())));
            status.setSpacingAfter(14);
            doc.add(status);

            PdfPTable table = new PdfPTable(new float[]{1.1f, 2f});
            table.setWidthPercentage(100);
            row(table, "Transaction ID", "#" + tx.id());
            row(table, "Status", tx.status().name());
            if (tx.failureReason() != null) row(table, "Reason", tx.failureReason());
            row(table, "From", party(tx.senderVpa()));
            row(table, "To", party(tx.receiverVpa()));
            row(table, "Signed on phone", when(tx.signedAt()));
            row(table, "Reached the bank", when(tx.receivedAt()));
            row(table, tx.status() == TransactionStatus.SETTLED ? "Settled" : "Completed", when(tx.completedAt()));
            row(table, "Mesh route", tx.hopCount() + (tx.hopCount() == 1 ? " hop" : " hops")
                    + (tx.bridgeNodeId() != null ? ", uploaded by " + tx.bridgeNodeId() : ""));
            row(table, "Packet hash", shortHash(tx.packetHash()));
            doc.add(table);

            Paragraph note = new Paragraph(
                    "This receipt comes from a portfolio demo of offline UPI payments. "
                            + "No real money moved. Generated " + WHEN.format(Instant.now()) + ".",
                    font(7.5f, Font.NORMAL, MUTED));
            note.setSpacingBefore(18);
            note.setAlignment(Element.ALIGN_LEFT);
            doc.add(note);
        } catch (DocumentException e) {
            throw new IllegalStateException("Could not build receipt for transaction " + tx.id(), e);
        } finally {
            if (doc.isOpen()) doc.close();
        }
        return out.toByteArray();
    }

    private String party(String vpa) {
        String name = accounts.findById(vpa).map(Account::getHolderName).orElse(null);
        return name == null ? vpa : name + "\n" + vpa;
    }

    private static void row(PdfPTable table, String label, String value) {
        table.addCell(cell(new Phrase(label, font(8.5f, Font.NORMAL, MUTED))));
        table.addCell(cell(new Phrase(new Chunk(value, font(9, Font.NORMAL, INK)))));
    }

    private static PdfPCell cell(Phrase phrase) {
        PdfPCell c = new PdfPCell(phrase);
        c.setBorder(Rectangle.BOTTOM);
        c.setBorderColor(LINE);
        c.setPaddingTop(6);
        c.setPaddingBottom(7);
        return c;
    }

    private static Font font(float size, int style, Color colour) {
        return new Font(Font.HELVETICA, size, style, colour);
    }

    static String inr(BigDecimal amount) {
        NumberFormat f = NumberFormat.getNumberInstance(Locale.forLanguageTag("en-IN"));
        f.setMinimumFractionDigits(2);
        f.setMaximumFractionDigits(2);
        return "INR " + f.format(amount);
    }

    private static String when(Instant t) {
        return t == null ? "-" : WHEN.format(t);
    }

    private static String shortHash(String hash) {
        return hash == null || hash.length() <= 24 ? String.valueOf(hash) : hash.substring(0, 24) + "…";
    }

    private static String headline(TransactionStatus s) {
        return switch (s) {
            case SETTLED -> "Paid successfully";
            case REJECTED -> "Refused by the bank";
            case FAILED -> "Could not be processed";
            case RECEIVED, DECRYPTED -> "Pending: the bank is still processing it";
        };
    }

    private static Color colour(TransactionStatus s) {
        return switch (s) {
            case SETTLED -> OK;
            case REJECTED, FAILED -> BAD;
            case RECEIVED, DECRYPTED -> PENDING;
        };
    }
}
