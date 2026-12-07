package com.yqxyy.bililab;
final class VideoQuality {
 static String name(int q){switch(q){case 16:return "360P (QN16)";case 32:return "480P (QN32)";case 64:return "720P (QN64)";case 74:return "720P60 (QN74)";case 80:return "1080P (QN80)";case 112:return "1080P高码率 (QN112)";case 116:return "1080P60 (QN116)";case 120:return "4K (QN120)";default:return q<0?"未知":"QN"+q;}}
 static boolean downgraded(int requested,int actual){return actual>0&&actual<requested;}
}
