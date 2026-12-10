package com.yqxyy.medialab;
import org.junit.Test;
import static org.junit.Assert.*;
import java.util.Arrays;
import java.util.HashSet;
public class ProviderRosterTest {
 @Test public void preservesSourceList(){
    assertEquals(671,ProviderRoster.TMDB);
    assertEquals(40,ProviderRoster.IDS.length);
    assertEquals(ProviderRoster.IDS.length,ProviderRoster.NAMES.length);
    assertEquals(ProviderRoster.IDS.length,ProviderRoster.EMBED.length);
    assertEquals(ProviderRoster.IDS.length,new HashSet<>(Arrays.asList(ProviderRoster.IDS)).size());
    assertTrue(Arrays.asList(ProviderRoster.IDS).contains("vidbolt"));
    assertTrue(Arrays.asList(ProviderRoster.IDS).contains("apiplayer"));
 }
}
