package com.yqxyy.bililab;
import java.io.IOException;
// Adapted error classification from kid-player (MIT).
final class BiliAccessException extends IOException {
 BiliAccessException(int code){super("B站拒绝或限制访问（"+code+"），停止本次请求。");}
 static boolean riskCode(int code){return code==401||code==403||code==412||code==429||code==-352||code==-401||code==-403||code==-412||code==-509;}
}
