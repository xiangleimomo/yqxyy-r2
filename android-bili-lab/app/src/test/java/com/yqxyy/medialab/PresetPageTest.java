package com.yqxyy.medialab;
import org.junit.Test;
import static org.junit.Assert.*;
public class PresetPageTest{
 @Test public void everyLineResolvesExistingTemplate(){
  int direct=0;
  for(int i=0;i<ProviderRoster.IDS.length;i++){
   String raw=LineAddress.resolve(ProviderRoster.defaultPage(i),ProviderRoster.TMDB);
   assertNotNull(raw);assertNull(MediaAddressPolicy.kind(raw));
   if(ProviderRoster.isDirectPreset(i))direct++;
   else assertTrue(raw.endsWith("#"+ProviderRoster.IDS[i]));
  }
  assertEquals(40,ProviderRoster.IDS.length);assertEquals(9,direct);
 }
 @Test public void rejectsInvalidIndex(){
  assertEquals("",ProviderRoster.defaultPage(-1));assertFalse(ProviderRoster.isDirectPreset(-1));
 }
}
