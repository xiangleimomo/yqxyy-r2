package com.yqxyy.medialab;
import org.junit.Test;
import java.util.Collections;
import static org.junit.Assert.*;
public class HandoffPolicyTest {
 @Test public void needsObservedIdentityAndPosition(){
  String video="https://example.com/movie.mp4";
  assertTrue(HandoffPolicy.canIdentify(video,Collections.singleton(video),60,10));
  assertFalse(HandoffPolicy.canIdentify(video,Collections.emptySet(),60,10));
  assertFalse(HandoffPolicy.canIdentify(video,Collections.singleton(video),60,61));
  assertFalse(HandoffPolicy.canIdentify(video,Collections.singleton(video),Double.POSITIVE_INFINITY,1));
  assertFalse(HandoffPolicy.canIdentify("blob:https://example.com/id",Collections.singleton("blob:https://example.com/id"),60,10));
 }
 @Test public void nativeMustMatchDuration(){
  assertTrue(HandoffPolicy.durationMatches(60500,60));
  assertFalse(HandoffPolicy.durationMatches(30000,60));
  assertFalse(HandoffPolicy.durationMatches(-1,60));
 }
}
