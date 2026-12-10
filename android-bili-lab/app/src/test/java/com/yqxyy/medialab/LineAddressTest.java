package com.yqxyy.medialab;
import org.junit.Test;
import static org.junit.Assert.*;
public class LineAddressTest {
 @Test public void resolvesOnlySuppliedTemplate(){
   assertEquals("https://example.org/embed/671",LineAddress.resolve("https://example.org/embed/{tmdbId}",671));
   assertNull(LineAddress.resolve("https://example.org/{unknown}",671));
   assertNull(LineAddress.resolve("http://example.org/embed/671",671));
   assertNull(LineAddress.resolve("https://user:pass@example.org/embed/671",671));
 }
 @Test public void embedsWithoutAddingMediaExtraction(){
   String h=LineAddress.embedHtml("https://example.org/embed/671?a=1&b=2");
   assertTrue(h.contains("iframe"));
   assertTrue(h.contains("a=1&amp;b=2"));
   assertTrue(h.contains("sandbox="));
 }
}
