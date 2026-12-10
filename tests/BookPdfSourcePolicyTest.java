package com.yqxyy.english;
public class BookPdfSourcePolicyTest {
 public static void main(String[] args) {
  check("book-1".equals(BookPdfSourcePolicy.id("/book-download/book-1.pdf")));
  check(BookPdfSourcePolicy.id("/book-download/../x.pdf")==null);
  check(BookPdfSourcePolicy.id("/book-download/%2e%2e.pdf")==null);
  check(BookPdfSourcePolicy.pone("https://u.pone.rs/test.pdf"));
  check(!BookPdfSourcePolicy.pone("https://u.pone.rs/test.pdf?token=1"));
  check(!BookPdfSourcePolicy.redirectAllowed("https://littlefox.com.evil.test/x",true));
  check(!BookPdfSourcePolicy.redirectAllowed("https://u.pone.rs@evil.test/test.pdf",false));
  check(BookPdfSourcePolicy.official("littlefox-c0006421").equals("https://res.littlefox.com/en/supplement/load_pdf/C0006421"));
  check(BookPdfSourcePolicy.pdf("%PDF-1.7".getBytes(),8));
  check(!BookPdfSourcePolicy.pdf("<html>".getBytes(),6));
  System.out.println("PASS: native PDF source and URL policy");
 }
 private static void check(boolean ok){if(!ok)throw new AssertionError();}
}
