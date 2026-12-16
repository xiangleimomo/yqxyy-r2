import assert from 'node:assert/strict';
import {cleanHtml,textParagraphs} from './core.mjs';
export const lemonadePanelProfile='lemonade_official_panels_v1';
const words=s=>s.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)||[];
const shape=[2,4,4,3,3,3,3,3,3,3,3,3,5,3,3,4];
const panels=/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi;
const entries=s=>[...s.matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(x=>cleanHtml(x[1])).filter(Boolean);
const opening=new Map(Object.entries({"C0005181":{"n":1,"readCount":45,"shape":[4,3,3,6,4,4,4,5,3,2,2,4,4,3,4],"sizes":[1,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005186":{"n":2,"readCount":46,"shape":[3,3,3,4,3,3,3,5,4,3,3,4,3,3,2,4],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005187":{"n":3,"readCount":37,"shape":[3,3,3,3,4,3,2,2,3,3,2,3,4,3,2],"sizes":[1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005189":{"n":5,"readCount":42,"shape":[2,2,4,4,4,3,3,3,2,3,3,3,4,3,3,4],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005190":{"n":6,"readCount":43,"shape":[3,3,4,3,3,4,3,3,4,4,2,3,3,2,3],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005191":{"n":7,"readCount":35,"shape":[3,3,2,3,1,3,2,2,4,3,2,3,4,2,3],"sizes":[1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005192":{"n":8,"readCount":44,"shape":[3,3,2,3,3,4,4,3,2,3,3,2,3,2,4,2],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1]},"C0005193":{"n":9,"readCount":41,"shape":[3,3,3,4,4,3,3,3,2,2,3,3,2,5,2],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005194":{"n":10,"readCount":49,"shape":[3,3,3,3,4,3,4,2,4,2,3,3,3,4,3,4,3],"sizes":[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005384":{"n":11,"readCount":44,"shape":[3,2,5,2,4,4,2,2,2,4,3,3,3,4,2,3],"sizes":[1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005385":{"n":12,"readCount":39,"shape":[4,3,3,3,3,3,4,2,4,3,3,3,3,3,2],"sizes":[1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]},"C0005386":{"n":13,"readCount":42,"shape":[3,4,1,4,4,3,3,4,4,3,3,3,4,3,3,3],"sizes":[1,1,1,1,1,1,1,1,1,1,1,2,1,1,1,1,1,1,1,1,2,1,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]}}));

function alignReviewedOpening(m,original,translated){
 const config=opening.get(m.fc_id);
 assert(m.translationProfile===lemonadePanelProfile&&m.seriesId==='little-fox-the-lemonade-detectives-fs0055'&&config&&m.episodeNumber===config.n,'Unexpected reviewed Lemonade opening profile');
 const source=textParagraphs(original),groups=[...translated.matchAll(panels)];
 assert.equal(source.length,config.readCount,'Official opening Read paragraph count changed');
 assert.equal(groups.length,config.shape.length*2,'Official opening panel count changed');
 const en=[],zh=[];
 for(const [i,len] of config.shape.entries()){
  const g=groups[2*i],z=groups[2*i+1];assert(g[1]==='e'&&z[1]==='k','Official opening panel order changed');
  const a=entries(g[2]),b=entries(z[2]);
  if(config.n===6&&i===6){
   const tail='"你在说什么？"吉尔问。';
   assert.equal(b.length,2,'Official episode 6 joined translation changed');
   assert.equal(a[2],'"What are you talking about?" Jill asked.','Official episode 6 speaker anchor changed');
   assert(b[1].endsWith(tail)&&b[1].split(tail).length===2,'Official episode 6 Chinese speaker anchor changed');
   b.splice(1,1,b[1].slice(0,-tail.length).trim(),tail);
  }
  if(config.n===9&&i===4){
   const tail='"没关系，"玛吉对小女孩说。';
   const cut=b[1]?.indexOf(tail);
   assert(b.length===3&&a.length===4&&cut>0&&b[1].split(tail).length===2,'Official episode 9 joined translation changed');
   assert(a[2].startsWith('"That\'s okay," Maggie told the younger girl.'),'Official episode 9 speaker anchor changed');
   b.splice(1,1,b[1].slice(0,cut).trim(),b[1].slice(cut));
  }
  if(config.n===10&&i===5){
   const tail='她看到了他们走来。';
   const cut=b[1]?.indexOf(tail);
   assert(b.length===2&&a.length===3&&cut>0&&b[1].split(tail).length===2,'Official episode 10 joined translation changed');
   assert(a[2].startsWith('She saw them coming.'),'Official episode 10 speaker anchor changed');
   b.splice(1,1,b[1].slice(0,cut).trim(),b[1].slice(cut));
  }
  if(config.n===11&&i===2){
   assert(b.length===4&&a.length===5&&a[0]==='It said:'&&a[1]==='The Lemonade Detectives'&&b[0]==='柠檬水侦探','Official episode 11 sign anchor changed');
   b.unshift('上面写着：');
  }
  if(config.n===11&&i===15){
   const tail='内森从口袋里抽出一张五美元的钞票';
   const cut=b[1]?.indexOf(tail);
   assert(b.length===2&&a.length===3&&cut>0&&b[1].split(tail).length===2,'Official episode 11 joined translation changed');
   assert(a[2].startsWith('Nathan pulled a five-dollar bill out of his pocket'),'Official episode 11 speaker anchor changed');
   b.splice(1,1,b[1].slice(0,cut).trim(),b[1].slice(cut));
  }
  assert.equal(a.length,len,'Official opening English panel changed');assert.equal(b.length,len,'Official opening Chinese panel changed');
  assert(a.every(x=>words(x).length>0)&&b.every(x=>/[\u3400-\u9fff]/u.test(x)),'Official opening subtitle is empty');
  en.push(...a);zh.push(...b);
 }
 assert.deepEqual(en.flatMap(words),source.flatMap(x=>words(x.text)),'Opening English no longer matches official Read');
 let i=0;
 const out=config.sizes.map((size,j)=>{
  const end=i+size,row={id:'p'+(j+1),text:en.slice(i,end).join(' '),translation:zh.slice(i,end).join(' ')};i=end;return row;
 });
 assert.equal(i,en.length,'Opening panel coverage incomplete');
 const corrections=config.n===1?[[21,'她微笑着说：','她咧嘴一笑。'],[22,'给婴儿的','给小孩子玩的'],[32,'祝你新好运','祝你的新生意顺利']]:
  config.n===2?[[37,'从逻辑上想一想.','从逻辑上想一想。'],[44,'一定是消失钱财时在附近的人','一定是钱不见时在附近的人']]:
  config.n===3? [[28,'滑着滑板翻滚到亨利身边','踩着滑板滑到亨利身边']]:
  config.n===5? [[4,"他们在你不注意的时候","她们在你不注意的时候"],[8,"那两个青少年","那两个女孩"],[9,"他们朝这个方向","她们朝这个方向"],[15,"您是说吉尔和阿什莉吗","你是说吉尔和阿什莉吗"],[16,"他们大约在十到十五分钟前经过。他们朝着镇上走了。","她们大约十到十五分钟前从这里经过，往镇上走了。"],[22,"他们可能不在餐厅","她们大概不在哪家餐厅里"],[23,"他们在药店或面包店","她们在药店或面包店"],[29,"化妆品过道","化妆品货架之间的过道"],[30,"他们没有注意到亨利在看他们，因为他们太忙于从货架上抓东西了。","她们忙着从货架上拿东西，没注意到亨利在看她们。"],[41,"那两个是干的","就是她俩干的"],[41,"他们偷了我的钱","她们偷了我的钱"],[42,"朝那边看过来","朝他们这边看过来"],[45,"你在哪里买到钱来买这些东西的？","你们哪来的钱买这么多东西？"],[48,"一秒钟内，他们都没有回答。","一时间，她们谁也没回答。"]]:
  config.n===6? [[2,"他紧随其后追赶那两个女孩，玛吉和科尔紧跟在他后面。","他赶紧追上去，玛吉和科尔紧随其后。"],[3,"是他们干的！","是她俩干的！"],[3,"他们偷了我的钱！我早该知道是他们！","她们偷了我的钱！我早该想到是她们！"],[4,"亨利对她说道。","亨利回头对她说。"],[4,"在我有机会问他们一些问题之前，先不要指责他们偷你的钱。","让我先问她们几句话，你先别认定是她们偷了你的钱。"],[10,"对他们说一些粗鲁的话","对她们说些难听的话"],[13,"艾什莉马上同意道","阿什莉赶紧附和"],[13,"我们把它放回去了","我们这就放回去"],[14,"润唇膏","唇彩"],[24,"我差点忘了","我把这事忘了"],[25,"你从来没有找到那笔钱","你还没找到那笔钱"],[28,"吉尔咬牙切齿，肘撞了她的朋友一下","吉尔压低声音说，还用胳膊肘顶了一下朋友的肋部"],[30,"我们已经同意不使用它","我们已经说好不花那笔钱"],[39,"玛吉盯着他们","玛吉盯着她们"],[42,"艾什莉说道","阿什莉说"]]:
  config.n===7? [[3,"几乎慢跑起来","几乎小跑起来"],[6,"我不知道诺拉为什么会偷你的钱","我在想，诺拉为什么要偷你的钱呢"],[6,"她看起来还太小了","她看着还小，不像会做这种事"],[7,"单独去偷玛吉的柠檬水摊","独自去偷玛吉摊上的钱"],[9,"我在我看的侦探电影里听到的","我在电视上的侦探片里听到的"],[9,"当某人勾结在一起时，意味着他们在一起工作。","说两个人勾结，就是说他们串通好一起干这件事。"],[13,"或许最后只是诺拉一个人做的","也许还真是诺拉一个人干的"],[14,"表现得鬼鬼祟祟和秘密重重","鬼鬼祟祟、神神秘秘的"],[16,"显得有罪","看起来确实有嫌疑"],[17,"他们走到一半，就看到了诺拉正在和另一个女孩交谈和笑闹","从半条街外，他们就看见诺拉正和另一个女孩有说有笑"],[20,"要求别人把钱还给你","就要她还钱"],[25,"像个秘密侦查","就像侦探蹲点监视"],[26,"沿着院子一边的篱笆后面","院子旁边的树篱后面"],[32,"没有看到她们","没有看到他们"],[32,"那个朋友正在采摘蒲公英来编到的皇冠里","她的朋友正摘蒲公英编进自己的花冠"],[35,"这正是玛吉需要听到的","玛吉一听这话，就认定是她干的"],[38,"我很抱歉","对不起"]]:
  config.n===8? [[2,"所以我这奇怪的感觉是错的","看来我的直觉错了"],[2,"但现在，她就在这里，承认了罪行","可现在，她就站在这儿，亲口承认了"],[7,"又开始感到那种奇怪的感觉","又觉得哪里不对劲了"],[7,"女孩们并没有这么说","那两个女孩没这么说"],[7,"她们只是说她们看到诺拉从桌子上抓了什么，并且看起来很鬼鬼祟祟","她们只说看见诺拉从桌上拿了什么，样子有点鬼鬼祟祟"],[8,"现在她开始看起来很固执","这会儿她倒摆出一副不肯松口的样子"],[15,"不是的，他们不是！","才不是呢！"],[24,"那一定是那些少女看到她的原因","那两个女孩看到的，肯定就是她在拿柠檬水"],[25,"她没有两件事都做","她没两样都偷"],[26,"诺拉可能够狡猾，能多拿到一些柠檬水","诺拉也许会偷偷多拿点柠檬水"],[31,"所以你们变贪婪了","你们就动了贪念"],[34,"内心的那种奇怪感觉比以往更强烈","他越发觉得哪里不对劲了"],[36,"借钱来支付这笔费用","借钱来付柠檬水的钱"],[37,"他们这么做了吗","他们真这么做了"],[44,"他们身上只穿着泳装","他俩身上只穿着泳衣"]]:
  config.n===9? [[0,"在柠檬水摊时只穿着泳装","来到柠檬水摊时只穿着泳衣"],[3,"害羞地说","不好意思地说"],[6,"买两个柠檬水","买两杯柠檬水"],[8,"对于诺拉来说，藏在手里会不会太多了呢？","那些钱是不是多到诺拉没法全藏在手里？"],[10,"我想这就证明了","我想这就说得通了"],[13,"酷。","那就好。"],[14,"对不起我多拿了的柠檬水，玛吉。","玛吉，对不起，我多拿了一杯柠檬水。"],[20,"她在现金失踪时一直在附近","钱不见的时候她就在附近"],[24,"她现在可不是警察","她现在没在警队上班"],[29,"他们以前有两个工资来支付账单，现在只有一个","他们以前有两份工资付账单，现在只有一份"],[33,"而且她买了两杯，给她和马蒂","而且她给自己买了两杯，还给马蒂买了一杯"],[37,"让我不能当摇滚明星","害我没法再玩摇滚明星的游戏"],[44,"这没关系","这不重要"]]:
  config.n===10? [[1,"这唯一的可能","这是唯一的可能"],[1,"其它嫌疑人都不是","其他嫌疑人都没拿钱"],[4,"去药店的购物之旅","到药店买点什么"],[6,"喝柠檬水并在滑板上做招式","咕咚咕咚地喝柠檬水，还在玩滑板特技"],[10,"他不需要用手","他不用把钱藏在手里"],[11,"玛吉吓了一跳","玛吉惊得倒吸一口气"],[13,"没有理由去记住它","谁会特地记住那个箱子呢"],[15,"我开始的时候并没有","我一开始也没想起来"],[16,"并意识到一定发生了什么","一下子就明白是怎么回事了"],[18,"回到你们家那里","去你家找你"],[25,"我们自己才刚发现","我们也刚刚想明白了"],[27,"你做到了","是你解开的"],[30,"现在我最好","现在我得"],[34,"和我们分享一些","分一点给我们"],[40,"这可能可以更快地赚到我的骑马课的钱","说不定这样能更快攒够骑马课的钱"],[44,"我们收入的10％","每笔报酬的10％"],[50,"无线续免费柠檬水","随便喝的免费柠檬水"],[53,"另一个案件","新案子"]]:
  config.n===11? [[1,"亨利正倒柠檬水时抬眼一瞥","亨利正倒着柠檬水，抬头看了一眼"],[3,"我们解决所有的大大小小的谜题","不管大小，什么谜案我们都能解"],[4,"第二个招牌是关于摊位新的生意","第二块招牌写的是摊位的新业务"],[7,"没有太大或太小的问题","案子不分大小，我们都接"],[8,"每个案件5美元另加费用","每件案子收费5美元，开支另算"],[10,"你有谜团吗","你有什么案子要我们查吗"],[12,"你确定你没有案件给我们吗","你真的没案子要我们查吗"],[16,"祝你享受你的柠檬水","慢慢喝"],[17,"祝你侦探社一切顺利","祝你们的侦探社一切顺利"],[19,"我们今天早上坐在这里，连一个案子都没有","我们在这儿坐了一上午，一个案子都没接到"],[21,"开始了柠檬水摊","才摆起了柠檬水摊"],[22,"从一开始就是个成功","一开张生意就很好"],[25,"然后—","然后——"],[29,"玛吉倒了他们的柠檬水","玛吉给他们倒柠檬水"],[31,"他从不离开他的滑板","他去哪儿都带着滑板"],[33,"他开始告诉他的朋友们他是如何成为嫌疑人的","他跟朋友讲起自己怎么成了嫌疑人"],[36,"有人带着谜团来","有人上门找我们查案"],[40,"全靠你了","这位顾客归你招呼"],[44,"当亨利靠近时，他看到内森此刻看起来并不太高兴","不过，等内森走近，亨利发现他看起来不太高兴"],[46,"我有一个谜团要你们来解","我有个案子交给你们"]]:
  config.n===12? [[1,"刚刚放下的五美元钞票，感到一阵兴奋的波动","刚拍在摊位上的那张五美元钞票，心里一阵激动"],[3,"科尔也听起来很兴奋","科尔的声音也透着兴奋"],[6,"不是要冒犯","你别介意"],[9,"她在邻里中因做奇怪的事情而出名","街坊们都知道她爱干些稀奇古怪的事"],[10,"她对所有事情都要和每个人争论","她什么事都爱跟别人争"],[10,"并假装它们是真的","假装它们是活的"],[12,"她假装她的玩具动物是真的","她把毛绒玩具当真动物玩"],[15,"他们几次在黑暗中发现她在外面走","有几次天黑以后，他们撞见她在外面走来走去"],[22,"这不公平","她这样可不应该"],[26,"但应该把这个还给你","不过这钱你先拿回去"],[28,"这可能不是个大谜团，但这并不意味着我们会免费解决它","这案子也许不大，可我们也不能白帮忙啊"],[29,"侦探社有保证","侦探社是有承诺的"],[38,"那么这是否意味着你会尝试解决我的谜团","那你们这是答应帮我查了"],[39,"柠檬水侦探团正在调查这个案件","柠檬水侦探接下这个案子了"],[43,"它在房子的后面，所以我们可以从后门进入","那间房在屋子后面，我们从后门进去吧"],[44,"他们在转角的瞬间看到一个窗户滑开","他们刚转过墙角，就看见一扇窗户滑开了"]]:
  [[0,"一边朝正在他们家院子里踮脚走路的诺拉追了上去","追向正蹑手蹑脚穿过院子的诺拉"],[7,"挡住了其他邻居房子的视线","把另一侧邻居的房子挡住了"],[7,"亨利很肯定诺拉在他们抓到她的时候是朝那里去的","亨利敢肯定，他们追上诺拉时，她正往树林那边走"],[11,"但是玛吉是个冲动的人。她经常说话之前没有经过思考","但玛吉容易冲动，常常没想清楚就开口"],[16,"门就在那儿，你知道的","门明明就在那儿"],[17,"我在赶时间","我当时着急"],[19,"这将使他们作为侦探的工作变得更加困难","这样一来，查起来就更难了"],[21,"回去里面","回屋"],[27,"上次我们对她有怀疑时，这个办法有效","上次我们怀疑她时，这办法不是挺管用吗"],[28,"上次我们守在诺拉的家里，她是无辜的","上次我们守在她家外面，结果她根本没偷钱"],[33,"她的睡觉时间是七点","她七点就上床睡觉"],[40,"在这一切开始后就开始锁起来了","自从她开始往外溜，就把后门锁上了"],[42,"那个在二楼，但她知道怎么爬下楼","她的房间在二楼，不过她知道怎么从外面下来"],[42,"这个是我们家火灾安全计划的一部分","那是我们家的火灾逃生方案之一"],[43,"我们两个窗户都观察","两扇窗户我们都盯着"],[47,"迅速穿过院子","飞快地跑过院子"]];
 for(const [j,before,after] of corrections){
  const x=out[j];assert.equal(x.translation.split(before).length,2,'Reviewed opening translation changed');x.translation=x.translation.replace(before,after);
 }
 return out;
}

export function alignReviewedLemonadePanels(m,original,translated){
 if([1,2,3,5,6,7,8,9,10,11,12,13].includes(m?.episodeNumber))return alignReviewedOpening(m,original,translated);
 assert(m.translationProfile===lemonadePanelProfile&&m.seriesId==='little-fox-the-lemonade-detectives-fs0055'&&m.episodeNumber===4&&m.fc_id==='C0005188','Unexpected reviewed Lemonade profile');
 const source=textParagraphs(original);
 assert.equal(source.length,43,'Original Read paragraphs changed');
 const groups=[...translated.matchAll(panels)];
 assert.equal(groups.length,shape.length*2,'Official translation panel count changed');
 const out=shape.map((length,i)=>{
  assert(groups[2*i][1]==='e'&&groups[2*i+1][1]==='k','Official panel order changed');
  const e=entries(groups[2*i][2]),z=entries(groups[2*i+1][2]);
  assert(e.length===length&&z.length===length,'Official sentence pairing changed');
  assert(e.every(x=>words(x).length>0)&&z.every(x=>/[\u3400-\u9fff]/u.test(x)),'Official English/Chinese sentence empty');
  return {id:'p'+(i+1),text:e.join(' '),translation:z.join(' ')};
 });
 assert.deepEqual(out.flatMap(x=>words(x.text)),source.flatMap(x=>words(x.text)),'Official full translation anchors differ from Read');
 // The reviewed skateboarding paragraph misread which object jumped and inverted
 // the observer in one sentence. Correct only the exact same hashed source wording.
 for(const [before,after] of [
  ['从人行道上跳下滑板','踩着滑板跳下人行道'],
  ['他每次看到瑞安动的时候，口袋就会打开','他看到瑞安每动一下，口袋就会张开']
 ]){
  const line=out[6].translation;assert.equal(line.split(before).length,2,'Reviewed translation wording changed');
  out[6].translation=line.replace(before,after);
 }

 return out;
}
