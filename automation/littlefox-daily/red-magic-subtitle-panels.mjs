import assert from 'node:assert/strict';
import {textParagraphs,cleanHtml} from './core.mjs';

export const redMagicPanelProfile='red_magic_official_panels_v1';
const words=s=>s.normalize('NFKC').toLowerCase().match(/[a-z0-9]+/g)||[];
export function alignApprovedRedMagicPanels(m,org,trans){
 const ep1=m.episodeNumber===1&&m.fc_id==='C0005405', ep2=m.episodeNumber===2&&m.fc_id==='C0005406', ep3=m.episodeNumber===3&&m.fc_id==='C0005407', ep4=m.episodeNumber===4&&m.fc_id==='C0005408', ep5=m.episodeNumber===5&&m.fc_id==='C0005456', ep6=m.episodeNumber===6&&m.fc_id==='C0005458', ep7=m.episodeNumber===7&&m.fc_id==='C0005457', ep8=m.episodeNumber===8&&m.fc_id==='C0005460', ep9=m.episodeNumber===9&&m.fc_id==='C0005479', ep10=m.episodeNumber===10&&m.fc_id==='C0005480', ep11=m.episodeNumber===11&&m.fc_id==='C0005481', ep12=m.episodeNumber===12&&m.fc_id==='C0005482', ep13=m.episodeNumber===13&&m.fc_id==='C0005483', ep14=m.episodeNumber===14&&m.fc_id==='C0005493', ep15=m.episodeNumber===15&&m.fc_id==='C0005494', ep16=m.episodeNumber===16&&m.fc_id==='C0005495', ep17=m.episodeNumber===17&&m.fc_id==='C0005496', ep18=m.episodeNumber===18&&m.fc_id==='C0005514', ep19=m.episodeNumber===19&&m.fc_id==='C0005515', ep20=m.episodeNumber===20&&m.fc_id==='C0005516', ep21=m.episodeNumber===21&&m.fc_id==='C0005517', ep22=m.episodeNumber===22&&m.fc_id==='C0005538', ep23=m.episodeNumber===23&&m.fc_id==='C0005539', ep24=m.episodeNumber===24&&m.fc_id==='C0005540', ep25=m.episodeNumber===25&&m.fc_id==='C0005541', ep26=m.episodeNumber===26&&m.fc_id==='C0005542', ep27=m.episodeNumber===27&&m.fc_id==='C0005558', ep28=m.episodeNumber===28&&m.fc_id==='C0005559', ep29=m.episodeNumber===29&&m.fc_id==='C0005560', ep30=m.episodeNumber===30&&m.fc_id==='C0005588', ep31=m.episodeNumber===31&&m.fc_id==='C0005589', ep32=m.episodeNumber===32&&m.fc_id==='C0005590', ep33=m.episodeNumber===33&&m.fc_id==='C0005599', ep34=m.episodeNumber===34&&m.fc_id==='C0005600', ep35=m.episodeNumber===35&&m.fc_id==='C0005601',ep36=m.episodeNumber===36&&m.fc_id==='C0005602', ep37=m.episodeNumber===37&&m.fc_id==='C0005603',ep38=m.episodeNumber===38&&m.fc_id==='C0005608',ep39=m.episodeNumber===39&&m.fc_id==='C0005609',ep40=m.episodeNumber===40&&m.fc_id==='C0005610',ep41=m.episodeNumber===41&&m.fc_id==='C0005616',ep42=m.episodeNumber===42&&m.fc_id==='C0005617',ep43=m.episodeNumber===43&&m.fc_id==='C0005618',ep44=m.episodeNumber===44&&m.fc_id==='C0005619',ep45=m.episodeNumber===45&&m.fc_id==='C0005628',ep46=m.episodeNumber===46&&m.fc_id==='C0005629',ep47=m.episodeNumber===47&&m.fc_id==='C0005630',ep48=m.episodeNumber===48&&m.fc_id==='C0005631',ep49=m.episodeNumber===49&&m.fc_id==='C0005641',ep50=m.episodeNumber===50&&m.fc_id==='C0005642',ep51=m.episodeNumber===51&&m.fc_id==='C0005716',ep52=m.episodeNumber===52&&m.fc_id==='C0005717',ep53=m.episodeNumber===53&&m.fc_id==='C0005718',ep54=m.episodeNumber===54&&m.fc_id==='C0005731',ep55=m.episodeNumber===55&&m.fc_id==='C0005733',ep56=m.episodeNumber===56&&m.fc_id==='C0005734',ep57=m.episodeNumber===57&&m.fc_id==='C0005735',ep58=m.episodeNumber===58&&m.fc_id==='C0005751',ep59=m.episodeNumber===59&&m.fc_id==='C0005752',ep60=m.episodeNumber===60&&m.fc_id==='C0005753',ep61=m.episodeNumber===61&&m.fc_id==='C0005754',ep62=m.episodeNumber===62&&m.fc_id==='C0005767',ep63=m.episodeNumber===63&&m.fc_id==='C0005771',ep64=m.episodeNumber===64&&m.fc_id==='C0005776',ep65=m.episodeNumber===65&&m.fc_id==='C0005777',ep66=m.episodeNumber===66&&m.fc_id==='C0005807',ep67=m.episodeNumber===67&&m.fc_id==='C0005808',ep68=m.episodeNumber===68&&m.fc_id==='C0005809',ep69=m.episodeNumber===69&&m.fc_id==='C0005810',ep70=m.episodeNumber===70&&m.fc_id==='C0005811',ep71=m.episodeNumber===71&&m.fc_id==='C0005846',ep72=m.episodeNumber===72&&m.fc_id==='C0005847',ep73=m.episodeNumber===73&&m.fc_id==='C0005848',ep74=m.episodeNumber===74&&m.fc_id==='C0005849',ep75=m.episodeNumber===75&&m.fc_id==='C0005854',ep76=m.episodeNumber===76&&m.fc_id==='C0005855',ep77=m.episodeNumber===77&&m.fc_id==='C0005856',ep78=m.episodeNumber===78&&m.fc_id==='C0005857',ep79=m.episodeNumber===79&&m.fc_id==='C0005858',ep80=m.episodeNumber===80&&m.fc_id==='C0005882',ep81=m.episodeNumber===81&&m.fc_id==='C0005883',ep82=m.episodeNumber===82&&m.fc_id==='C0005884',ep83=m.episodeNumber===83&&m.fc_id==='C0005885',ep84=m.episodeNumber===84&&m.fc_id==='C0005896',ep85=m.episodeNumber===85&&m.fc_id==='C0005897',ep86=m.episodeNumber===86&&m.fc_id==='C0005898',ep87=m.episodeNumber===87&&m.fc_id==='C0005899',ep88=m.episodeNumber===88&&m.fc_id==='C0005933',ep89=m.episodeNumber===89&&m.fc_id==='C0005934',ep90=m.episodeNumber===90&&m.fc_id==='C0005935',ep91=m.episodeNumber===91&&m.fc_id==='C0005936',ep92=m.episodeNumber===92&&m.fc_id==='C0005937',ep93=m.episodeNumber===93&&m.fc_id==='C0005943',ep94=m.episodeNumber===94&&m.fc_id==='C0005944',ep95=m.episodeNumber===95&&m.fc_id==='C0005945',ep96=m.episodeNumber===96&&m.fc_id==='C0005946',ep97=m.episodeNumber===97&&m.fc_id==='C0005947',ep98=m.episodeNumber===98&&m.fc_id==='C0005948',ep99=m.episodeNumber===99&&m.fc_id==='C0005949',ep100=m.episodeNumber===100&&m.fc_id==='C0005950',ep101=m.episodeNumber===101&&m.fc_id==='C0007117',ep102=m.episodeNumber===102&&m.fc_id==='C0007118',ep103=m.episodeNumber===103&&m.fc_id==='C0007119',ep104=m.episodeNumber===104&&m.fc_id==='C0007120',ep105=m.episodeNumber===105&&m.fc_id==='C0007121',ep106=m.episodeNumber===106&&m.fc_id==='C0007122',ep107=m.episodeNumber===107&&m.fc_id==='C0007123',ep108=m.episodeNumber===108&&m.fc_id==='C0007124',ep109=m.episodeNumber===109&&m.fc_id==='C0007125',ep110=m.episodeNumber===110&&m.fc_id==='C0007126',ep111=m.episodeNumber===111&&m.fc_id==='C0007127',ep112=m.episodeNumber===112&&m.fc_id==='C0007128',ep113=m.episodeNumber===113&&m.fc_id==='C0007129',ep114=m.episodeNumber===114&&m.fc_id==='C0007130',ep115=m.episodeNumber===115&&m.fc_id==='C0007131',ep116=m.episodeNumber===116&&m.fc_id==='C0007132',ep117=m.episodeNumber===117&&m.fc_id==='C0007133',ep118=m.episodeNumber===118&&m.fc_id==='C0007134',ep119=m.episodeNumber===119&&m.fc_id==='C0007135',ep120=m.episodeNumber===120&&m.fc_id==='C0007136',ep121=m.episodeNumber===121&&m.fc_id==='C0007137',ep122=m.episodeNumber===122&&m.fc_id==='C0007138',ep123=m.episodeNumber===123&&m.fc_id==='C0007139',ep124=m.episodeNumber===124&&m.fc_id==='C0007140',ep125=m.episodeNumber===125&&m.fc_id==='C0007141',ep126=m.episodeNumber===126&&m.fc_id==='C0007142',ep127=m.episodeNumber===127&&m.fc_id==='C0007143',ep128=m.episodeNumber===128&&m.fc_id==='C0007144',ep129=m.episodeNumber===129&&m.fc_id==='C0007145',ep130=m.episodeNumber===130&&m.fc_id==='C0007146',ep131=m.episodeNumber===131&&m.fc_id==='C0007148',ep132=m.episodeNumber===132&&m.fc_id==='C0007149',ep133=m.episodeNumber===133&&m.fc_id==='C0007150',ep134=m.episodeNumber===134&&m.fc_id==='C0007151',ep135=m.episodeNumber===135&&m.fc_id==='C0007152',ep136=m.episodeNumber===136&&m.fc_id==='C0007153',ep137=m.episodeNumber===137&&m.fc_id==='C0007154',ep138=m.episodeNumber===138&&m.fc_id==='C0007155',ep139=m.episodeNumber===139&&m.fc_id==='C0007156',ep140=m.episodeNumber===140&&m.fc_id==='C0007157',ep141=m.episodeNumber===141&&m.fc_id==='C0007158',ep142=m.episodeNumber===142&&m.fc_id==='C0007159',ep143=m.episodeNumber===143&&m.fc_id==='C0007160',ep144=m.episodeNumber===144&&m.fc_id==='C0007161',ep145=m.episodeNumber===145&&m.fc_id==='C0007162',ep146=m.episodeNumber===146&&m.fc_id==='C0007163',ep147=m.episodeNumber===147&&m.fc_id==='C0007164',ep148=m.episodeNumber===148&&m.fc_id==='C0007165',ep149=m.episodeNumber===149&&m.fc_id==='C0007166',ep150=m.episodeNumber===150&&m.fc_id==='C0010171',ep151=m.episodeNumber===151&&m.fc_id==='C0010173',ep152=m.episodeNumber===152&&m.fc_id==='C0010174',ep153=m.episodeNumber===153&&m.fc_id==='C0010175',ep154=m.episodeNumber===154&&m.fc_id==='C0010176',ep155=m.episodeNumber===155&&m.fc_id==='C0010177',ep156=m.episodeNumber===156&&m.fc_id==='C0010178',ep157=m.episodeNumber===157&&m.fc_id==='C0010179';
 assert(m.translationProfile===redMagicPanelProfile&&m.seriesId==='little-fox-red-magic-fs0059'&&(ep1||ep2||ep3||ep4||ep5||ep6||ep7||ep8||ep9||ep10||ep11||ep12||ep13||ep14||ep15||ep16||ep17||ep18||ep19||ep20||ep21||ep22||ep23||ep24||ep25||ep26||ep27||ep28||ep29||ep30||ep31||ep32||ep33||ep34||ep35||ep36||ep37||ep38||ep39||ep40||ep41||ep42||ep43||ep44||ep45||ep46||ep47||ep48||ep49||ep50||ep51||ep52||ep53||ep54||ep55||ep56||ep57||ep58||ep59||ep60||ep61||ep62||ep63||ep64||ep65||ep66||ep67||ep68||ep69||ep70||ep71||ep72||ep73||ep74||ep75||ep76||ep77||ep78||ep79||ep80||ep81||ep82||ep83||ep84||ep85||ep86||ep87||ep88||ep89||ep90||ep91||ep92||ep93||ep94||ep95||ep96||ep97||ep98||ep99||ep100||ep101||ep102||ep103||ep104||ep105||ep106||ep107||ep108||ep109||ep110||ep111||ep112||ep113||ep114||ep115||ep116||ep117||ep118||ep119||ep120||ep121||ep122||ep123||ep124||ep125||ep126||ep127||ep128||ep129||ep130||ep131||ep132||ep133||ep134||ep135||ep136||ep137||ep138||ep139||ep140||ep141||ep142||ep143||ep144||ep145||ep146||ep147||ep148||ep149||ep150||ep151||ep152||ep153||ep154||ep155||ep156||ep157),'Unexpected Red Magic panel profile');
 const shape=ep157?[4,3,4,3,4,3,5,4,3,2,3,3]:ep156?[4,4,2,3,4,3,2,3,3,3,2,3,2]:ep155?[3,4,3,3,3,3,3,2,2,6,5,3,4]:ep154?[3,3,3,3,3,2,2,3,2,3,3,3,4]:ep153?[3,3,4,4,4,3,3,4,4,4,3,3,2]:ep152?[1,4,3,5,2,3,2,4,3,3,3,3,4]:ep151?[3,1,3,3,6,4,3,3,4,3,4,4]:ep150?[5,3,2,4,3,2,3,3,2,3,3,3,3]:ep149?[5,3,2,3,3,1,4,3,4,2,3,4,4,4,3]:ep148?[4,3,5,4,4,3,3,3,4,3,3,2,4,4]:ep147?[2,4,4,3,2,4,4,3,4,4,3,2,3,3]:ep146?[5,5,4,4,3,4,4,4,4,3,5,3,5,5]:ep145?[5,4,4,4,3,4,5,4,4,5,3,2,3,3]:ep144?[4,5,4,3,2,3,5,2,4,3,3,4,6]:ep143?[6,4,4,3,3,4,4,3,3,3,4,4,4,5]:ep142?[3,4,4,5,4,5,5,4,4,4,3,3,2,3]:ep141?[5,5,5,3,4,5,4,3,5,4,4,3,4,4]:ep140?[4,4,4,4,4,4,3,4,2,3,4,3,4,4]:ep139?[4,1,4,3,3,3,3,4,4,4,3,4,3,3]:ep138?[4,4,4,2,3,4,3,3,3,3,4,3,2]:ep137?[3,3,3,4,3,5,2,4,2,5,3,3,5,3]:ep136?[2,4,3,4,5,4,4,4,3,2,4,5,4,5,3]:ep135?[4,2,2,3,4,4,3,3,4,2,4,4,3,4]:ep134?[4,4,5,3,3,4,3,3,3,3,4,5,3,4]:ep133?[3,3,4,3,4,3,2,3,3,2,2,2,2,3]:ep132?[4,3,2,4,4,4,3,2,3,3,3,3,3,3]:ep131?[3,4,3,3,5,3,5,4,5,3,4,5,2,3]:ep130?[3,4,3,3,4,3,4,4,4,4,5,4,3,3]:ep129?[3,3,3,3,4,4,3,5,4,3,6,4,4,3,4]:ep128?[4,3,4,4,1,5,4,3,4,5,3,4,4,3]:ep127?[3,4,3,3,3,1,3,3,4,2,3,3,4,4]:ep126?[4,3,3,3,4,4,3,5,3,4,4,4,6,4,5]:ep125?[3,3,4,3,4,6,4,3,4,4,5,6,4,3]:ep124?[5,4,4,4,4,4,3,3,3,3,3,6,4,3,4]:ep123?[4,1,4,3,3,3,2,2,3,3,3,2,3,3,3,3]:ep122?[4,3,4,3,3,4,4,3,3,3,3,3,3,3,3,5]:ep121?[4,3,3,2,2,4,3,2,3,3,2,3,4,3,1,4]:ep120?[5,4,3,3,2,4,5,4,4,3,2,3,6,3,3]:ep119?[3,5,4,3,5,5,3,3,3,3,5,2,4,4,4]:ep118?[3,5,3,3,2,3,4,3,2,3,4,3,4,4]:ep117?[2,2,6,3,4,5,3,5,3,4,4,3,5,3]:ep116?[5,3,4,4,3,4,3,3,3,3,3,4,2,4,3,3]:ep115?[3,4,2,3,3,2,3,2,3,2,3,3,4,4,3]:ep114?[4,2,4,3,4,3,2,4,3,4,3,4,4,5]:ep113?[5,4,4,3,4,4,2,1,3,1,4,3,3,3,1,4]:ep112?[3,4,4,4,3,3,3,4,4,4,5,3,3,2,3,3]:ep111?[3,3,4,3,3,4,3,4,4,5,4,3,4,4,3,4]:ep110?[2,3,3,4,4,3,4,4,4,4,4,4,4,4,4,6]:ep109?[3,4,3,3,2,2,3,4,3,4,3,5,4,4,3,2]:ep108?[2,3,4,3,3,5,4,4,5,2,2,4,4,2,5]:ep107?[3,3,3,3,2,4,3,3,3,3,3,4,2,3,4]:ep106?[4,4,3,2,3,4,4,3,4,2,5,2,4,6,4]:ep105?[3,4,3,2,2,4,3,3,3,2,2,3,3,3,3]:ep104?[2,3,3,2,3,2,3,3,3,4,3,2,3,3,5]:ep103?[5,3,3,3,3,5,4,2,3,4,4,3,3,2,2,3]:ep102?[2,2,3,3,1,2,3,3,3,3,3,4,5,2,3]:ep101?[1,3,4,4,3,3,4,5,5,2,2,2,4,3,3,3]:ep100?[2,4,3,3,3,3,3,3,4,3,4,3,4,2,3,2]:ep99?[4,3,3,4,3,2,3,3,2,4,3,3,4,4,2,3]:ep98?[3,2,3,4,4,2,4,2,2,4,3,2,1,2,4,3]:ep97?[3,3,5,3,3,4,3,3,4,3,3,5,4,4,3,2,4]:ep96?[4,3,3,4,3,3,3,4,3,3,3,2,3,4,2,4]:ep95?[5,5,4,3,3,4,4,5,3,3,3,4,3,4,5,3,4,4]:ep94?[4,3,4,6,3,4,5,3,3,4,2,3,2,4,3,2]:ep93?[2,4,4,3,4,4,4,3,2,3,3,3,3,4,2,3]:ep92?[4,4,3,4,5,3,3,5,3,4,2,2,3,3,4,3]:ep91?[3,3,4,4,3,3,3,3,3,3,3,3,4,4,3,2]:ep90?[3,4,4,6,5,4,3,4,3,3,3,3,4,4,4,4]:ep89?[5,6,5,4,5,5,4,4,5,3,4,4,4,5,4,3]:ep88?[4,3,4,4,5,4,4,4,3,4,4,4,4,4,5,5]:ep87?[5,4,5,3,6,3,3,3,3,4,3,3,3,5,3,4]:ep86?[4,3,2,1,3,3,3,1,3,3,4,3,5,3,2,4]:ep85?[4,4,3,3,4,3,3,3,3,3,2,3,2,2,2,4]:ep84?[4,4,3,4,4,4,5,3,4,4,4,3,4,3,3,4]:ep83?[3,4,3,4,3,3,4,4,5,3,4,3,3,2,4,3,4]:ep82?[3,3,4,1,4,3,4,4,6,5,4,3,5,3,3,4]:ep81?[3,3,3,4,4,2,4,4,3,4,3,3,3,5,3,4]:ep80?[3,3,4,3,3,4,2,3,3,4,4,3,4,4,4,4]:ep79?[3,3,3,3,3,3,4,3,4,5,4,2,2,2,3,3]:ep78?[4,3,3,4,3,4,3,4,3,4,1,4,4,4,4,4]:ep77?[3,3,4,4,5,4,3,3,4,3,3,2,3,5,3]:ep76?[3,4,4,4,5,5,5,4,4,4,2,5,4,3,5,4]:ep75?[4,4,3,3,4,3,3,3,2,3,3,3,4,3,2,3]:ep74?[4,3,3,3,4,3,3,3,3,4,4,4,4,3,5,4]:ep73?[3,4,4,3,3,3,4,4,3,3,3,2,3,4,4,3]:ep72?[3,2,3,3,2,5,3,3,3,2,3,3,3,3,2,2]:ep71?[3,3,3,4,3,2,2,2,2,2,3,2,2,2,3,3]:ep70?[3,4,2,3,4,3,2,3,2,3,2,5,3,3,3,3]:ep69?[5,3,3,4,6,4,3,3,5,4,3,4,3,2,2,3]:ep68?[4,4,4,3,3,3,3,4,4,6,3,3,3,3,3,3]:ep67?[2,3,3,3,5,4,2,3,2,3,3,3,4,1,3,3]:ep66?[2,2,3,3,2,3,4,4,3,2,3,3,5,2,4,2]:ep65?[3,3,3,3,4,3,2,2,3,2,3,5,3,3,4,3]:ep64?[3,2,3,5,3,4,3,2,3,4,3,3,3,3,3,3]:ep63?[4,3,4,2,2,3,3,3,4,3,2,1,3,4,4]:ep62?[2,5,4,6,1,4,4,3,3,2,3,3,3,4]:ep61?[2,3,2,4,3,5,4,4,4,4,4,4,4,4,3]:ep60?[3,4,4,2,2,3,4,3,3,4,3,2,2,2,2]:ep59?[3,4,3,3,4,2,3,3,3,4,5,3,4,3,4]:ep58?[3,4,4,3,5,4,3,3,4,4,4,5,4,3,4]:ep57?[4,3,4,3,3,4,3,3,3,3,4,5,5,5,5]:ep56?[3,4,3,3,3,3,2,3,4,4,3,3,3,5,4]:ep55?[4,4,3,3,3,2,3,3,2,3,2,2,4,3,3]:ep54?[2,2,4,2,2,3,2,4,2,3,3,2,4,2,3]:ep53?[3,3,5,3,4,2,4,4,4,4,4,4,4,5,3]:ep52?[2,3,3,3,5,2,4,4,2,4,4,3,3,4,3]:ep51?[4,4,2,2,3,3,3,3,4,4,3,1,3,3,3]:ep50?[3,4,4,5,5,4,3,2,5,3,4,4,2,2,2,1]:ep49?[3,4,5,6,3,3,2,2,3,5,4,3,3,4,3,3]:ep48?[2,3,3,2,4,3,3,3,3,3,3,4,2,4,2]:ep47?[3,2,5,3,3,3,2,5,2,4,3,4,3,2,2]:ep46?[3,3,5,3,5,3,3,2,3,3,3,2,4,3,3]:ep45?[3,5,3,4,4,4,4,2,4,4,2,2,4,3,4]:ep44?[5,3,3,2,3,3,4,3,4,2,4,2,3,4,3]:ep43?[3,2,3,4,3,3,3,3,3,3,3,4,3,4,4,4]:ep42?[2,2,2,2,3,3,3,5,4,3,4,3,3,3,2]:ep41?[2,3,2,3,3,3,2,2,2,3,3,2,2,2]:ep40?[3,3,3,2,3,2,5,3,4,4,3,4,3,5,3]:ep39?[3,4,3,3,3,2,2,2,2,3,2,4,2,3,3]:ep38?[4,3,4,3,4,3,3,5,5,5,2,3,3,3,3]:ep37?[4,4,3,3,5,3,4,4,4,3,5,3,3,4,4]:ep36?[4,4,3,4,2,2,4,3,4,3,2,3,4,4,4]:ep35?[2,3,3,2,2,2,4,3,3,3,3,3,3,3]:ep34?[3,3,2,3,4,3,4,3,5,3,3,4,4,4,5]:ep1?[2,5,1,4,3,3,2,2,2,3,4,2,3,3,3]:ep2?[3,2,2,4,2,3,2,4,2,3,2,4,4,3,4,2,2]:ep3?[4,3,3,2,3,1,2,2,2,2,3,2,3,2,2]:ep4?[3,3,2,2,2,2,3,4,4,4,2,2,2,3,4,2]:ep5?[3,3,3,3,3,3,2,4,4,3,3,4,6,2,2,3]:ep6?[2,4,3,4,3,4,3,2,3,3,3,3,2,2,2]:ep7?[3,3,4,4,3,2,2,4,2,2,2,3,3,2,3,4]:ep8?[2,3,2,3,3,3,2,4,4,4,2,4,4,4,4]:ep9?[5,4,5,4,5,5,4,5,4,5,3,3,4,3,3,4]:ep10?[3,1,2,2,3,2,2,3,3,3,3,2,2,3]:ep11?[3,4,2,2,4,3,2,2,4,3,4,4,4,3,3]:ep12?[2,3,3,4,3,4,4,3,3,4,4,4,3,5,3]:ep13?[3,3,3,3,3,3,3,4,4,2,2,2,2,2,2,3]:ep14?[4,2,3,3,3,5,4,4,3,3,4,3,2,2,3,4]:ep15?[3,3,3,3,3,4,3,3,3,2,3,2,2,2,2]:ep16?[2,3,4,3,3,4,3,2,2,3,3,3,3,4,3]:ep17?[4,3,3,3,4,1,2,5,4,4,3,4,4,4,4,4]:ep18?[2,3,3,2,4,3,2,4,4,4,4,2,2,2,3]:ep19?[2,3,3,3,3,1,5,3,4,3,2,2,5,3,2,4]:ep20?[2,4,4,1,3,4,3,3,4,3,2,2,3,3,3]:ep21?[3,3,3,3,4,4,5,4,3,3,3,4,2,3,4,2]:ep22?[4,3,5,4,4,3,3,3,2,3,5,3,3,5,4]:ep23?[4,4,3,2,1,3,3,2,3,3,3,3,3,3]:ep24?[2,5,3,5,3,3,4,4,5,3,3,2,3,2,3]:ep25?[4,3,2,2,3,3,3,4,5,3,2,3,4,5]:ep26?[2,3,2,3,3,3,3,3,4,2,3,4,3,4,4]:ep27?[6,3,4,2,3,3,3,3,4,3,2,2,3,4,2,3]:ep28?[4,4,4,5,4,2,3,4,3,2,3,4,4,2,2,3]:ep29?[2,4,3,3,2,2,3,3,3,3,4,2,3,4,4,3,3,1]:ep30?[2,3,2,4,4,4,2,3,3,3,2,3,2,2,4,4]:ep33?[5,3,3,2,2,3,4,4,4,4,4,4,4,3]:ep32?[4,3,2,4,4,3,3,5,3,2,4,2,3,4,3]:[5,4,4,5,3,4,5,3,3,2,3,3,4,4,4];
 const cells=[...trans.matchAll(/<div\s+class=["']([ek])["']\s*>((?:\s*<div\s+class=["']talk["']\s*>\s*<span>[\s\S]*?<\/span>\s*<\/div>)+)\s*<\/div>/gi)];
 assert.equal(cells.length,2*shape.length,'Official Red Magic panel count changed');
 const rows=m=>[...m[2].matchAll(/<span>([\s\S]*?)<\/span>/gi)].map(x=>cleanHtml(x[1])).filter(Boolean);
 const result=shape.map((count,i)=>{
  const a=cells[2*i],b=cells[2*i+1];assert(a[1]==='e'&&b[1]==='k','English and Chinese panels are not paired');
  const e=rows(a),z=rows(b);assert(e.length===count&&z.length===(ep3&&i===12?3:(ep4&&i===4)||(ep13&&i===7)||(ep38&&i===12)||(ep40&&i===6)||(ep42&&i===11)?2:1)&&z.every(t=>/[\u3400-\u9fff]/u.test(t)),'Official Red Magic panel layout changed');
  return {id:'panel'+(i+1),text:e.join(' '),translation:z.join(' ')};
 });
 const canonical=textParagraphs(org);assert.equal(canonical.length,ep1?38:ep2?44:ep3?30:ep4?43:ep5?48:ep6?37:ep7?43:ep8?47:ep9?65:ep10?30:ep11?44:ep12?46:ep13?39:ep14?46:ep17?52:ep18?42:ep19?46:ep20?42:(ep21||ep22)?53:ep23?38:ep24?49:(ep25||ep26)?43:(ep27||ep28)?49:ep29?50:ep30?44:ep31?58:ep32?45:ep33?47:ep34?53:ep35?34:ep36?47:ep37?50:ep38?49:ep39?39:ep40?47:ep41?27:ep42?44:ep43?47:ep44?43:ep45?52:ep46?45:ep47?41:ep48?40:ep49?53:ep50?48:ep51?44:ep52?47:ep53?49:(ep54||ep55)?37:ep56?42:ep57?55:ep58?53:ep59?50:ep60?37:ep61?49:ep62?43:ep63?44:ep64?45:ep65?47:ep66?44:ep67?45:ep68?54:ep69?57:ep70?43:ep71?38:ep72?41:ep73?48:ep74?53:ep75?49:ep76?60:ep77?47:ep78?56:ep79?50:ep80?53:ep81?51:ep82?57:ep83?58:ep84?56:ep85?46:ep86?42:ep87?57:ep88?64:ep89?69:ep90?60:ep91?51:ep92?55:ep93?49:ep94?52:ep95?69:ep96?47:ep97?58:ep98?42:ep99?45:ep100?48:ep101?48:ep102?37:ep103?52:ep104?39:ep105?37:ep106?53:ep107?44:ep108?51:ep109?50:ep110?58:ep111?54:ep112?54:ep113?49:ep114?49:ep115?44:ep116?54:ep117?52:ep118?46:ep119?56:ep120?54:ep121?46:ep122?53:ep123?45:ep124?56:ep125?56:ep126?59:ep127?43:ep128?50:ep129?56:ep130?51:ep131?52:ep132?44:ep133?39:ep134?51:ep135?46:ep136?56:ep137?48:ep138?42:ep139?46:ep140?51:ep141?58:ep142?53:ep143?54:ep144?48:ep145?53:ep146?58:ep147?45:ep148?49:ep149?48:ep150?39:ep151?41:ep152?40:ep153?44:ep154?34:ep155?42:ep156?37:ep157?41:39,'Official Red Magic Read layout changed');
 const readOnlyOmission='Wyssa hurried over. The Niffians rushed to greet her.';
 if(ep128)assert(result[9].text.startsWith(readOnlyOmission+' '),'Episode 128 authorized parallel-panel opening changed');
 assert.deepEqual(words(result.map((x,i)=>ep128&&i===9?x.text.slice(readOnlyOmission.length):x.text).join(' ')),words(canonical.map(x=>x.text).join(' ')),'Official Red Magic English differs between Read and translation');
 if(ep157){const edits=[[0,"把你的宠物留在后面","把你的宠物留在这儿"],[0,"这样的动物，她可能想进一步研究他","这样的动物，她可能会把它留下来研究"],[0,"她可能会把它留下来研究","她可能会想仔细研究它"],[1,"如果他们相信了他们呢","如果大人反倒相信了呢"],[3,"梅莉丝再次看向赞","梅莉丝又看了看辛"],[3,"她粗糙的布袋里","她的粗布袋里"],[3,"做成了泥浆糊","调成了泥膏"],[4,"保持静止，辛。我们错过了一块地方","别动，辛。还有一处没涂到"],[5,"不确定一种丘波是什么样子","不知道丘波长什么样"],[6,"这就是我们能做的最好的了","这已经是我们能做到的最好伪装了"],[6,"以我们目前的速度","照这个速度"],[7,"来创造更舒适的鞋子","变出一双更舒服的鞋"],[7,"梅莉丝通过告诉访客更多关于她自己的事情来分散他们的注意力","梅莉丝讲起自己的事，好让两人忘了赶路的辛苦"],[8,"存放干粮","储存干谷物"],[10,"这应该是个简单的问题","这伤不难治"],[10,"这种药水相当稀有，并且难以制作，你知道的","这药水很少见，也不好配，你知道吧"],[10,"她对自己的工作听起来很自豪","听得出来，她对自己的本事颇为自豪"],[11,"哇，感谢","哇，谢谢"],[11,"用狡诈的眼神盯着辛","眯着眼睛盯着辛"]];for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Reviewed EP157 wording changed: '+i+' '+from+' // '+result[i].translation);result[i].translation=result[i].translation.replace(from,to);}return result;}
 if(ep156){const edits=[[0,"如何创造东西","怎么变出东西"],[1,"梅莉丝听起来有些分心","梅莉丝显然心不在焉"],[1,"他是一只龙","它是一条龙"],[1,"你是怎么制作食物的","你会怎么弄出吃的来"],[2,"我该怎么准备它","我怎么做饭"],[2,"解锁咒语","解开镣铐的咒语"],[4,"一杯好喝的空气莓汁","一杯冰凉爽口的空气莓汁"],[5,"用一只手在腿上摩擦以增加摩擦力","一边用一只手使劲搓腿"],[5,"一个单独的空气浆果，干枯且干燥","一颗干瘪的空气莓"],[5,"惊人的技艺","惊人的魔法"],[6,"空气浆果","空气莓"],[6,"辛急切地咬了下去","辛赶紧一口吞下"],[7,"治疗一个擦伤","治好一道擦伤"],[8,"矮小的树","歪歪扭扭的小树"],[10,"摩擦是一种将其集中以完成你想要的事情的方法","靠摩擦就能把魔力聚起来，做想做的事"],[11,"那些遗物","那些魔法遗物"],[11,"超级浓缩的魔法能量","高度浓缩的魔力"]];for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Reviewed EP156 wording changed');result[i].translation=result[i].translation.replace(from,to);}return result;}
 if(ep155){const edits=[[0,"稳稳地落到了脚上","双脚稳稳落地"],[0,"仍然被束缚在他的身上","还被魔法镣铐和他锁在一起"],[0,"二人摔倒在地，纠缠在一起，四肢交错","两人摔倒在地，手脚缠作一团"],[1,"他的肘部在佩达的耳朵里","他的胳膊肘正顶着佩达的耳朵"],[2,"以产生更多的摩擦","想靠摩擦多聚一点魔力"],[3,"毫无色彩","灰蒙蒙的"],[4,"无力的灰绿色芽苗","蔫蔫的灰绿色嫩芽"],[4,"某种花园","一块菜园"],[5,"对她能注意到这样的小细节感到印象深刻","佩服她连这样的小细节都能注意到"],[6,"别追其他东西","你可别又追什么东西"],[7,"我们到这里后解除了束缚咒语","我们是到了这里之后才解开魔法镣铐的"],[8,"她的声音不确定地停了下来","她迟疑着没再说下去"],[10,"佩达深思熟虑地说","佩达若有所思"],[11,"治愈/","治愈！"],[11,"一个聚焦词","聚念用的咒语"]];for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Reviewed EP155 wording changed');result[i].translation=result[i].translation.replace(from,to);}return result;}
 if(ep154){
  const edits=[[0,"回到漩涡感到高兴","回到漩涡而高兴"],[0,"\"坚持住！\"","\"抓紧！\""],[1,"这是她第一次感到一丝恐慌","她这才感到一阵心慌"],[1,"但现在，一个虫洞每几分钟才出现一次","可现在，每隔几分钟才有一个虫洞掠过"],[2,"暗淡、滴水的树木","黑沉沉、滴着水的树木"],[3,"拜访过这个可怕的世界","去过这个可怕的世界"],[4,"让我们确保不丢失彼此","咱们得先保证不会走散"],[4,"她用手指揉搓，产生摩擦","她搓动手指，聚起魔力"],[5,"佩拉","佩达"],[5,"第一条龙在闪避的同时，吐出火球试图躲避","红龙不断喷出火球，紫龙左躲右闪"],[6,"重重地一声撞击，几乎让佩达从虫洞上的抓握松脱","砰的一声，震得佩达差点松开了虫洞边缘"],[8,"有时会有点破坏性","有时也会搞点破坏"],[9,"身体里的魔法能量正在快速流失","体内最后一点魔力也在慢慢流失"],[10,"还没有","不一定"],[11,"我们再去那里几率有多大","哪有那么巧，会让我们再碰上那儿"],[11,"佩达拉着自己爬到他身边看看","佩达也攀到他身旁，往里张望"],[12,"苍白的棕色草丛覆盖着平坦的草原","一片平坦的荒原上，稀稀拉拉长着枯黄的草"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP154 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return [...result.slice(0,7),{id:result[7].id,text:result[7].text+' '+result[8].text,translation:result[7].translation+' '+result[8].translation},...result.slice(9)];
 }
 if(ep153){
  const edits=[[0,"他感到身后猛地一拉，虫洞放开了他和辛","有人猛地往后一拽，把他和辛从虫洞里扯了出来"],[0,"赞咕哝了一声","赞闷哼一声"],[1,"达布和格莉丝匆匆走了过来。达布说：\"干得好，佩达。赞和辛都快被卷进去了！\"","达布和格莉丝匆匆走来。\"好样的，佩达！\"达布说。\"刚才赞和辛差点都被吸进去了！\""],[1,"格莉丝抱怨说，\"晚餐","格莉丝抱怨道。\"晚餐"],[2,"研究一下这个谜题","研究一下这个谜语"],[3,"赞释放了辛","赞松开辛"],[5,"它看起来像一个生气的巨魔吗","它是不是很像一个生气的巨魔"],[6,"谜语里有一句提到‘根部’","谜语里有一句提到‘深扎’"],[6,"而洞里的东西某种程度上是重要的","这个洞里的东西说不定很重要"],[7,"于是她和赞一起摩擦手掌","于是她和赞一起搓手，合力施咒"],[7,"佩达坐回自己的脚跟上","佩达往后一坐，蹲了下来"],[8,"连辛和那只小怪物也注意到了","连辛和意切奇也察觉到了"],[9,"一小片肮脏的金属碎片","一小片沾满泥污的金属"],[10,"在佩达能回答之前","佩达还没来得及回答"],[10,"用尾巴拍了拍","用尾巴抽了"],[11,"勉强抓住一只龙的翅膀，随后它便消失了","在小龙消失前勉强抓住它的一只翅膀"],[12,"他的整个手臂随着辛消失了","整条手臂也跟着辛被吸了进去"],[12,"他、意切奇和佩达","他、辛和佩达"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP153 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep152){
  const edits=[[0,"搅拌一锅散发着难闻气味的巨大铁锅汤","搅着一口大铁锅里的炖菜，气味很难闻"],[0,"锅旁边有一个毛茸茸的条纹生物伸展开来，享受着温暖的火焰的热量","一只毛茸茸的条纹小兽趴在锅旁，暖烘烘地烤着火"],[1,"一声巨的泼水声","扑通一声巨响"],[2,"随意毁掉一个可怜的虚无者的晚餐","冒冒失失的，毁了我这个无魔老太婆的晚饭"],[3,"我们可以修复你的，嗯，汤吗","我们能帮你把，呃，汤弄好吗"],[3,"虚无者女人","不会魔法的老妇人"],[6,"赞把辛放下，放下了缰具","赞把辛放到地上，松开了缰具"],[6,"裤子和鞋子","裤子和那只鞋"],[8,"格莉丝对他说微笑道","格莉丝朝他笑了笑，说"],[8,"兹恩","辛"],[9,"人。，达布在附近","人。不远处，达布"],[9,"\"触摸与看见。’\"","\"‘伸手可触，抬眼可见。’\""],[10,"无需攀爬","无须攀爬"],[11,"他们都没有靠得足够近，而以正常方式打开它","他们谁也没有靠到能直接打开虫洞的位置"],[12,"辛创造火焰需要魔法能量","辛喷火也要用魔力"],[12,"他正朝它直奔而去","他正直冲虫洞飞去"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP152 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep151){
  const edits=[[0,"就在辛的火焰呼吸点燃桌子木面的一瞬间，她迅速把书拿走","木桌眼看就要被辛喷出的火点着，她抢先一把抽走了书"],[0,"这是那本书唯一已知的版本","据我们所知，那本书只剩这一本"],[1,"可能没有人读过整本书","现在活着的人也许没有谁读过整本书"],[2,"\"我们应该离开这里。赞说","\"我们还是先离开这里吧。\"赞说"],[4,"深入时间的根部，触摸与看见——无须攀爬","深扎在时光深处， 伸手可触，抬眼可见，无须攀爬"],[5,"这个解释这对赞来说已经足够了","赞听到这里就够了"],[5,"另一个工作项目","又一个研究项目"],[7,"夺取政权的阴谋","夺权的阴谋"],[9,"赞需要锻炼一下","辛该活动活动了"],[11,"谢谢你们，我们在那里见！瞬间移动\"。","谢谢你们，待会儿见！瞬移！\""],[11,"瞬间移动离开了","瞬移离开了"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP151 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep150){
  const edits=[[0,"赞站在瀑布的顶部。雾气从深深的、闪闪发光的池塘中升起，远远在下面","赞站在瀑布顶端，远远望见下方深潭波光闪闪，水雾冉冉升起"],[0,"我来了！","我跳啦！"],[1,"一起坠落","一起往下落"],[1,"他轻轻地掉入水池","他轻轻落进水潭"],[1,"这很典型。她非常勇敢","她一向这样大胆"],[2,"一个虚无者","一名无魔者"],[2,"赞觉得他们现在是一对是件很不错，但这也让他感到有点不舒服","赞觉得他俩在一起挺好的，可心里也有点不自在"],[4,"他们几个人种唯一的红魔法师","他们几个当中仅有的两名红魔法师"],[5,"以极快的速度吞噬着虫洞","虫洞一出现就被它们吞掉"],[6,"我们都不想念吞食鱼.","我们谁也不想念吞食鱼。"],[6,"你想念斯凯利亚吗？","斯凯利亚有什么是你想念的吗？"],[7,"现在是佩达的生日蛋糕时间","该给佩达切生日蛋糕了"],[8,"他们可以偶尔借助快速旅行的魔法设备，\"瞬间转移加速器\"，互相拜访","靠能快速远行的魔法装置「瞬移加速器」，他们偶尔还能见上一面"],[10,"魔法的古代历史","魔法界的古代历史"],[11,"关于古老时代之前的时间信息更少","关于古老时代以前的资料就更少了"],[12,"我几乎对我的朋友们一无所知了","我都快不了解自己的朋友了"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP150 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep149){
  const edits=[[0,"啪！","扑通！"],[0,"一波浪潮冲过他的头顶","一个浪头淹过他的头顶"],[1,"把自己从面具上解放出来","解开锁住你和面具的锁链"],[1,"在你从魔法界那里偷走所有魔法之前，我宁愿我们两个一起淹死","我宁可和你一起淹死，也不会让你偷走魔法界的全部魔法"],[3,"创造能量施展","凝聚力量施展"],[4,"瞬间移动到大学","瞬移到大学"],[5,"赞很难不同意","赞也深有同感"],[6,"传送回沼泽底","瞬移回沼泽底"],[6,"干扰了投票的蟾蜍","在投票蟾蜍身上动了手脚"],[7,"虚无者权利团体","无魔者权益团体"],[8,"我想亲眼看看他不能逃脱的样子","我想亲眼确认他逃不出去"],[11,"突然亮起了灯光和音乐","灯光突然亮起，音乐也响了起来"],[12,"甚至马夫也在场","就连马夫也来了"],[14,"瞬间转移加速器","瞬移加速器"],[14,"它们将使你们在第一城和沼泽底之间只通过一次瞬间转移就可以到达","有了它们，在第一城和沼泽底之间，只要瞬移一次就能到"],[14,"赞震惊得一时间说不出话来","赞惊喜得一时说不出话来"],[14,"心中充满了美好的感受","心里满是欢喜"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP149 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep148){
  const edits=[[0,"保护咒语","护盾咒"],[0,"但那太强大了","但护盾太强了"],[2,"正把面具拿到装置上","正拿着面具走向装置"],[2,"往小屋方向飞来","朝小屋飞了半截"],[4,"我再也拖不动他了","我已经拖不动他了"],[4,"空白虫子","空白虫"],[5,"空白虫子","空白虫"],[5,"空白虫子","空白虫"],[7,"空白虫子惊恐地发出声音","空白虫吓得咔嗒直响"],[10,"瞬间移动","瞬移"],[10,"无法传送走","却瞬移不走"],[12,"小虚无者","小无魔者"],[13,"忽略他们","别理他们"],[13,"瞬间转移","瞬移"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP148 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep147){
  const edits=[[0,"莫布咯咯笑道","莫布轻笑了一声"],[0,"眼神愤怒而遥远","眼里带着怒意，目光却像是望着远处"],[0,"你可以把这个算作你又毁灭的一个世界","你又能把一个世界算到自己毁掉的那笔账上了"],[1,"你不能因为你在做的事情而责怪她","你做的事，不能怪到她头上"],[2,"在古代，漩涡要小得多","在古代，漩涡比现在小得多"],[2,"许多世界还没有发展出来，或者与其他世界连接","许多世界尚未成形，或者还没和其他世界连通"],[2,"这让漩涡更容易导航","那时在漩涡里认路也容易得多"],[3,"它是来自另一个世界的兽类","它取自另一个世界的野兽"],[4,"纪律时代接管的一群傻瓜","纪律时代上台的那群傻瓜"],[4,"他们不希望魔法对每个人都可用","他们不想让每个人都能用魔法"],[6,"我的名字是一个古老的家族名字","我的名字是家族里传下来的"],[8,"她的声音戛然而止，空气中突然充斥着窸窣作响的触角敲击声","她话还没说完，空气中就响起了触角碰撞的咔嗒声"],[8,"他大喊着伸手去抓其中一只甲虫，但那甲虫在他指尖合拢前便敏捷地溜走了","他伸手去抓其中一只甲虫。但还没抓住，那只甲虫就溜走了"],[9,"但是他的身体也在慢动作中移动","可他也只能慢吞吞地动"],[10,"空白虫子","空白虫"],[10,"更少自由意志","也几乎没有自己的意愿"],[10,"像一个空白虫子","像空白虫一样"],[11,"整个种族","那里所有的人"],[11,"空白虫子","空白虫"],[12,"生活在一个无思无想的空白虫子中的感觉","自己变成没有思想的空白虫，会是什么感觉"],[12,"或者知道他关心的人必须以那种方式生活","也想到自己在乎的人不得不过那种日子，又会怎样"],[13,"那个咒语感觉奇怪","刚才那个咒语真怪"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP147 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep146){
  const edits=[[0,"虫洞是危险的","走虫洞太危险了"],[0,"完美。","太好了。"],[0,"我们现在就去那里","我们这就瞬移过去"],[2,"老妇人刚刚出现在附近","老妇人刚瞬移到附近"],[3,"她用手指指向赞","她直直地指着赞"],[3,"六七只巨魔","六只巨魔"],[4,"维萨在赞能够喘息之前，又把他们拉向另一个虫洞","赞还没来得及喘口气，维萨就把他们拉向另一个虫洞"],[5,"苦艾树的阴凉处闲着","虫树的树荫下闲坐"],[6,"大帐篷","大棚屋"],[6,"另一间帐篷","另一间棚屋"],[7,"否则我们就太晚了","要不然我们早就来不及阻止莫布了"],[8,"赞塔的面具","赞塔面具"],[8,"别剧透，维萨","别说破了，维萨"],[9,"别想瞬间转移","别想瞬移逃走"],[9,"不允许你那样","不会让你们得逞"],[9,"正再次啼叫的辛","又在吹哨的辛"],[10,"赞塔的面具","赞塔面具"],[11,"再试图接管魔法界","再一次试图统治魔法界"],[11,"旅行装置","传送装置"],[11,"旅行装置","传送装置"],[11,"然后把苦艾树拉进来","再把虫树跟着我一起拉进虫洞"],[12,"把苦艾树通过虫洞带走","把虫树从虫洞带走"],[13,"你是说魔法的源头……源头是真的？","源头……你是说所有魔法的源头？"],[13,"那棵树从漩涡中汲取了所有魔法的能量","那棵树从漩涡里汲取了魔法界的全部能量"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP146 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep145){
  const edits=[[0,"啪！","扑通！"],[0,"佩达和格莉丝在一秒钟后出现了","一秒钟后，佩达和格莉丝也在附近出现了"],[0,"孩子们迅速跑过巨魔","孩子们很快甩开了巨魔"],[1,"我觉得我们不应该使用瞬间转移","不过我觉得我们别用瞬移"],[1,"不小心传送到他们身边","一下子瞬移到它们跟前"],[2,"检查是否有巨魔","看看有没有巨魔"],[3,"至少是找赞","至少是来找赞的"],[3,"他一路沿着一条街走过另一条街","他领着大家穿过一条又一条街"],[4,"玩藏猫猫","玩捉迷藏"],[6,"我的结合咒语","我的团聚咒"],[6,"但我很怀疑它的效果","不过效果恐怕也好不了多少"],[6,"她似乎觉得帮助莫布达到这样的力量水平有她的责任","莫布变得这么强，她似乎觉得自己也有责任"],[8,"我希望我们能带上遥视眼","要是我们带了遥视眼就好了"],[8,"那可能能指引我们找到像装置一样强大的能量源","它或许能引我们找到像那台装置那样强大的能量源"],[9,"他可能不会想到要阻止或更改他的目录条目","他可能顾不上隐藏或更改目录里的资料"],[10,"佩达喘了口气","佩达倒吸了一口气"],[11,"顶部是一张正在讥笑着的莫布的照片，下面是他的名字","最上面是莫布的照片和名字，照片里的他带着冷笑"],[12,"似乎对这个并不太担心","似乎并不太在意"],[13,"粘糊糊的护盾咒语","黏糊糊的护盾咒"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP145 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep144){
  const edits=[[0,"莫布的目光扫过人群。市民们感到害怕和困惑","莫布扫视人群。市民们既害怕又困惑"],[0,"他对那个傻瓜感到厌倦","他已经烦透了那个傻瓜"],[0,"您的伙伴接管","您的搭档接管"],[1,"拉特诺","拉德诺"],[1,"拉特诺","拉德诺"],[1,"仪式长袍","典礼长袍"],[1,"用魔法将长袍放到自己头上","用魔法让长袍从头顶落下，披到自己身上"],[3,"他的秘密伙伴是莫布","他的秘密搭档是莫布"],[4,"达布用手握住了他的手臂","达布抓住他的手臂，把他拦了下来"],[5,"瞬间转移进了舱口","瞬移进了屋里"],[5,"嗅探鹅嗅探鹅发出不耐烦的鸣叫，还啄了一下赞恩的腿以示问候","嗅探鹅不耐烦地叫了一声，还啄了赞的腿一下，算是打招呼"],[5,"动物的碗","给动物盛食物的碗"],[6,"达布急切地看着鹅吞下食物","达布看着鹅迫不及待地把食物吞了下去"],[6,"达布用她自己的语言对鹅叫道","达布学着鹅叫，跟它打了声招呼"],[7,"赞在看着她离开时感到奇怪","看着鹅飞走，赞心里有些说不出的感觉"],[8,"很好，你们是安全的","太好了，你们都没事"],[9,"互相摩擦着手掌","搓着各自的手掌"],[10,"空气中的气氛感觉危险而不确定","气氛紧张，没人知道接下来会发生什么"],[11,"周围传出了惊叹和喊叫声","四周响起了惊呼和叫喊"],[12,"他再次猛地一响指","他又打了个响指"],[12,"那五彩纸屑在燃烧","五彩纸屑竟然烧了起来"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP144 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep143){
  const edits=[[0,"震惊在赞心中蔓延","赞震惊不已"],[0,"维娜和马夫以及其他几个人一起消失了","维娜、马夫和另外几个人瞬移离开"],[0,"她没有再说任何话就消失了","她没再说什么，便瞬移走了"],[1,"但我们需要告诉某人关于莫布的事","但我们得找人说说莫布的事"],[1,"我们在这里无所事事的时间越长","我们在这里干等得越久"],[2,"再次对她学习魔法的能力感到印象深刻","又一次佩服她学魔法这么快"],[3,"他停下了说话，喘着气。一股强大的魔法能量袭来","一股强大的魔法能量袭来，他突然住了嘴，倒吸一口气"],[3,"一个看不见的力量","一股看不见的力量"],[3,"失落的遗物","失踪的遗物"],[4,"拼命地吹口哨，随着赞和他的朋友们被拖向城市中心","急得不停发出哨声，眼看赞和朋友们被拖向市中心"],[5,"关于外星魔法","关于其他世界的魔法"],[5,"人类搜索咒语","寻人咒"],[7,"发现强迫咒语释放了他","发现强迫咒不再拉着他了"],[7,"她微笑着说：","她微微一笑。"],[8,"如此快乐非常惊讶","这么开心，感到十分惊讶"],[8,"一件仪式长袍","一件典礼长袍"],[8,"一个扩音咒语让他的声音在吵闹的人群中能被听见","扩音咒让他的声音压过了人群的喧闹"],[9,"告诉新国王莫布的回归","让新国王知道莫布回来了"],[10,"我叫你来的原因是要把我的新伙伴布罗姆介绍给你们","我请大家来，是想介绍我的新搭档布罗姆"],[10,"伙伴？","搭档？"],[11,"掀起他的头巾","掀下兜帽"],[11,"他的广泛而富有创意的魔法能力","他强大又出人意料的魔法"],[11,"一位女性大喊道：\"不可能！我甚至","\"不可能！\"一位女士大喊。\"我甚至"],[13,"布罗姆向前推","布罗姆冲上前"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP143 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep142){
  const edits=[[0,"并迅速瞬间转移","，立刻瞬移离开"],[0,"她可能是唯一一个有能力阻止莫布的人","也许只有她有能力阻止莫布"],[1,"我几乎没有时间抓住达布和格莉丝","我瞬移离开实验室前，只来得及拉住达布和格莉丝"],[2,"这叫做结合咒语","这叫团聚咒"],[2,"她用手擦了擦额头","她用双手揉了揉额头"],[3,"赞叹了口气","赞叹了一口气"],[4,"到达虫木区","到达虫树区"],[5,"粘稠的发光浆果布丁墙","黏糊糊的发光浆果布丁墙"],[6,"我已经派了一只消息飞蛾去拉德诺那儿提醒他了","我已经派传信飞蛾通知拉德诺了"],[8,"帮我们想想如何处置莫布","帮我们想想怎么应对莫布"],[9,"投票！投票！它大声叫道","\"投票！投票！\"它大声叫道"],[10,"投票的蟾蜍一直负责选举","选举一直由投票蟾蜍负责"],[10,"格莉丝说。蟾蜍们跳着去寻找更多的选民","格莉丝问。投票蟾蜍蹦走了，去找下一批选民"],[11,"他推开了一位正要碰触那只蟾蜍的女人","他从一位正要碰那只蟾蜍的女士身旁挤了过去"],[12,"他用大而发光的字母在选票上写下名字","他用又大又亮的字母在选票上写下自己的选择"],[13,"蟾蜍的舌头伸出","蟾蜍猛地伸出舌头"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP142 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep141){
  const edits=[[0,"但他能听到巨魔的低沉吼声作为回应","不过他听得见巨魔用低沉的吼声回应"],[3,"现在快告诉我你旅行的情况。你找到了莫布吗","快说说你们这一路的情况，找到莫布了吗"],[4,"莫布真的在策划什么隐没","莫布果然没安好心"],[4,"我们刚从王宫出来","我们刚才在王宫那边"],[5,"他说他需要它们，因为他的生命受到了威胁","他说有人威胁要他的命，所以他需要这些巨魔"],[7,"至少在选举之前","至少等到选举结束"],[8,"没有她我们无法过去","没有她我们就进不去"],[9,"赞迅速刻画好了飞蛾","赞飞快地在传信飞蛾上写好消息"],[9,"赞对辛吹口哨辛","赞吹了声口哨叫来辛"],[9,"瞬间移动到实验室","瞬移到实验室"],[10,"玛莉微笑着说：\"我来这里检查文物时收到了你的消息","玛莉笑了。\"我在过来查看遗物的路上收到了你的传信飞蛾"],[10,"安全咒语","防护咒"],[10,"特殊的护盾咒语","特殊的护盾咒"],[11,"但是进去之后，赞不知道从哪里开始了","但进去之后，赞不知道从哪里下手"],[13,"为什么想见他们","为什么想看这些树枝"],[13,"那她为什么如此渴望为他的父母工作","那她为什么那么想为赞的父母工作"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP141 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep140){
  const edits=[[0,"他睁开眼睛，揉了揉碰到了石头的膝盖。","他睁开眼睛，揉了揉刚刚重重撞在石头上的膝盖。"],[1,"走路进城了","走了一小段路进城"],[2,"有魔法的海报漂浮在每个街角上","魔法海报几乎飘满了每个街角的上空"],[2,"四处行走，喧哗着名字和标语","四处走动，高喊候选人的名字和竞选口号"],[2,"只见拉德诺的名字正以发光字母的形式显现在天空中","赞抬头一看，拉德诺的名字正用发光的字母写在天空中"],[3,"格莉丝喘息着","格莉丝倒吸了一口气"],[3,"我们在往返于边疆的过程中一定耽搁了比我们意识到的更长的时间","我们往返边疆花的时间，肯定比我们以为的还长"],[3,"我希望法拉还是自由的","希望法拉还没被抓"],[4,"快点，我们走吧","快，我们瞬移过去吧"],[4,"他们传送到了特普洛的邻居","他们瞬移到了特普洛家附近"],[5,"他们向前走了一步","他们走近了些"],[5,"她报告说","她说道"],[5,"杰夫在那里吗","杰夫也在那里吗"],[6,"格莉丝迅速低下身来","格莉丝迅速落回地面"],[6,"他用声音转移咒语将声音送向她","他用传声咒把声音送到她耳边"],[6,"佩达在赞带路时问","赞带大家走向那棵树时，佩达问道"],[7,"她可能可以告诉我们在我们离开期间发生的重要事情","她或许能告诉我们这段时间发生了什么大事"],[7,"如果囚犯被释放了，或者有其他什么事呢","万一囚犯已经获释了呢"],[7,"现在我们回来，我们应该知道要面对什么","既然回来了，我们得先弄清楚情况"],[9,"我理解你需要在沼泽底躲一段时间","你在沼泽底躲一阵子也很正常"],[9,"施了一个安全咒语","施了一道防护咒"],[12,"格莉丝从她们落脚的河浅滩上走了出来","格莉丝从他们落进去的河滩浅水里走了出来"],[13,"赞和格莉丝招来大帽子","赞和格莉丝变出两顶大帽子"],[13,"他的声音逐渐消失，然后惊呼出声","他说着说着没了声，突然倒吸一口气"]];
  for(const [i,from,to] of edits){assert(result[i].translation.includes(from),'Approved Red Magic EP140 translation wording changed');result[i].translation=result[i].translation.replace(from,to);}
  return result;
 }
 if(ep139){
 for(const row of result)row.translation=row.translation.replaceAll('游牧民族','游牧民').replaceAll('看石','远望石');
 result[0].translation=result[0].translation.replace('格莉丝的眼睛充满了泪水','格莉丝眼里噙满了泪水').replace('快点结束这件事','我现在就结束这一切');
 result[2].translation=result[2].translation.replace('他从眼角瞥见了突然的动静','他用余光瞥见旁边突然有了动静').replace('从远望石的岩石底部','从远望石底下的乱石间').replace('缠住格莉丝，将她拖了起来，直接拉到了高原边缘','套住格莉丝，猛地把她拉离地面，拽过平台边缘');
 result[3].translation=result[3].translation.replace('防止格莉丝跌落','接住了落下来的格莉丝').replace('悄悄接近这群人','悄悄靠近他们');
 result[4].translation=result[4].translation.replaceAll('护盾法术','护盾咒');
 result[5].translation=result[5].translation.replace('一对游牧民','两名游牧民').replace('眼中闪烁着恐惧的神情','一个个吓得瞪大了眼睛');
 result[7].translation=result[7].translation.replace('她的声音渐渐消失','她的声音低下去，没再往下说').replace('赞替她补充道','赞替她把话说完');
 result[8].translation=result[8].translation.replace('你们可以和我们一起','你们可以跟我们走').replace('躲在达布身边，看上去还是如释重负的样子','紧挨着达布，似乎还在为获救而庆幸').replace('提醒大家','给大家报信');
 result[9].translation=result[9].translation.replace('不知感恩的小孩','没良心的小鬼');
 result[10].translation=result[10].translation.replace('要有更多的东西才能让我倒下','区区一只沙兽还要不了我的命').replace('显然莫布没有做好研究','看来莫布的功课没做足');
 result[12].translation=result[12].translation.replace('佩达用肘子撞了他一下','佩达用胳膊肘轻轻碰了碰他').replace('光芒四射的宝石从维萨扭曲的手中露出一角','维萨枯瘦的手上露出一点宝石的亮光');
 result[13].translation=result[13].translation.replace('朝第一城飞驰而去','飞快地朝第一城而去');
 return result;
 }
 if(ep138){
 result[0].translation=result[0].translation.replace('他跑着','他拔腿就跑').replace('他的余光中注意到游牧民朝另一个方向消失在一些灌木丛中','他用余光瞥见游牧民往另一边跑，消失在灌木丛里');
 result[1].translation=result[1].translation.replace('你们不愿意见到我吗','见到我不高兴吗').replace('你的朋友怎么样','那见到你们的朋友呢');
 result[2].translation=result[2].translation.replace('佩达哭着','佩达喊道').replace('勉强停住，差点被烧伤','险险地刹住脚步，才没被烧伤').replace('你的朋友现在还好','你们的小朋友没事，暂时没事').replace('我受够了她的哭泣','我听够了她的哭声');
 result[3].translation=result[3].translation.replace('我让你的朋友保持健康和强壮','我特地让你们的朋友保持好状态').replace('她的魔法能量能达到巅峰','她的魔法能量正好处于巅峰');
 result[4].translation=result[4].translation.replace('它们最终都没有了魔力，通常还死了','他们的魔力都被抽光了，而且往往连命都保不住').replace('他可以争取一点时间','就能争取一点时间');
 result[5].translation=result[5].translation.replace('发现它的目的','知道它是干什么的').replace('避免好奇的目光','避开爱打探的人').replace('同事','同伙').replace('一个同事','一个同伙');
 result[6].translation=result[6].translation.replace('提供动力把我的装置运输到第一城的合适人选','给我的装置提供前往第一城的动力，再合适不过了').replace('我觉得你们比这聪明','我还以为你们更聪明呢');
 result[7].translation=result[7].translation.replace('一副微弱的注入手套','一副魔力微弱的灌注手套').replace('他不安地想知道佩达是否是对的','心里一阵不安：佩达会不会说对了');
 result[8].translation=result[8].translation.replace('吐出这个词，仿佛这个词有着很糟糕的味道一样','说到“哥哥”两个字时，像是尝到了什么难吃的东西').replace('就像我的一生中我的家庭成员们所做的那样','我家里人一辈子都在阻挠我，他也一样').replace('我的旅行让我对魔法的了解比你们这些愚蠢的红魔法师知道的要多得多','我四处旅行，学到的魔法比你们这些笨红魔法师一辈子能知道的还多');
 result[9].translation=result[9].translation.replace('很快就超过了她的基础课程，开始自学','很快就学完了她教的基础，开始自学').replace('回到她的故乡','回到她的故乡世界').replace('赞的脑袋里充满了莫布刚刚说的所有内容','莫布刚说的这一切让赞脑子直发晕');
 result[10].translation=result[10].translation.replace('为她回来救你争取时间','拖到她回来救你们').replace('你……是什么意思','你……你是什么意思');
 result[11].translation=result[11].translation.replace('莫布弯了弯手指向格莉丝','莫布朝格莉丝勾了勾手指').replace('向他猛地一动','猛地被拉向他').replaceAll('弹了弹手指','打了个响指');
 return result;
 }
 if(ep137){
 result[1].translation=result[1].translation.replace('如果那些甲虫是一种莫布用来保护他的装置的奇怪外星生物呢','那些甲虫会不会是莫布从另一个世界弄来守着装置的怪物');
 result[2].translation=result[2].translation.replace('看守这里，并在莫布靠近时提醒你','在这儿望风。要是莫布靠近，就提醒你们').replace('游牧民们希望远离那个装置','游牧民们不想靠近那个装置');
 result[3].translation=result[3].translation.replace('不会让他的装置处于没有防御的状态','不会让他的装置毫无防护');
 result[6].translation=result[6].translation.replace('一个声音信息','用声音传信').replace('通过空气和地面发送声波，形成思想和情感','让声波通过空气和地面传出去，传达我们的想法和感受').replace('以形成魔法能量的喷发','激起一阵阵魔法能量');
 result[7].translation=result[7].translation.replace('我们希望你能和我们在一起','希望你回到我们身边').replace('他们两个人','她们两人').replace('覆盖更多的地方','搜的范围就更大');
 result[8].translation=result[8].translation.replace('你可能会迷路','你们可能会迷路').replace('一个游牧民族的人','一个游牧民').replace('你的朋友','你们的朋友').replaceAll('蹄类动物','蹄兽').replace('鼻孔张开','鼻孔张得老大');
 result[9].translation=result[9].translation.replace('他们要去哪儿','它们要去哪儿');
 result[10].translation=result[10].translation.replace('一股红魔法师共享能量猛烈地袭来，差点让他跌倒','一股强烈的红魔法共享撞得他踉跄了一下，差点摔倒').replace('头部因能量而剧烈疼痛','那股共享震得他头痛欲裂');
 result[12].translation=result[12].translation.replace('好的多','好得多');
 result[13].translation=result[13].translation.replace('发出了一声疯狂的狂笑','突然放声大笑').replace('寒意沿着脊柱滑下','寒意顺着脊背往下窜');
 return result;
 }
 if(ep136){
 for(const row of result)row.translation=row.translation.replaceAll('看石','远望石').replaceAll('洞穴嘶蛇','洞穴嘶虫');
 result[0].translation=result[0].translation.replace('魔法能量震荡将赞击向空中','魔法冲击波把赞震向空中').replace('洞穴的天花板','洞顶');
 result[1].translation=result[1].translation.replace('维萨被拉了起来','维萨离开了那块大石头').replace('疯狂踢蹬着双腿躲避咬向脚踝的利齿','洞穴嘶虫纷纷伸爪来抓，她赶紧乱蹬双腿躲开').replace('绳索持续上升，直至将她带到崖顶，两名游牧民迅速将她拉至安全地带','她越升越高，终于到了坑口。两名游牧民把她拉到了安全的地方');
 result[2].translation=result[2].translation.replace('他用脚抵住自己，撞到了墙上','他撞上岩壁时赶紧用脚撑住');
 result[3].translation=result[3].translation.replace('该是你报答我救过你那么多次的时候了','我救过你那么多回，这次总算轮到你还我人情了').replace('谢谢你。','不客气。');
 result[5].translation=result[5].translation.replace('他们就都在沙漠中骑行了','大家就骑着蹄兽穿过沙漠').replace('你确定你在跟随正确的能量吗','你确定没追错那股能量吗');
 result[6].translation=result[6].translation.replace('那是莫布最后一次被看到的地方','我们最后一次见到莫布就是在那里');
 result[7].translation=result[7].translation.replace('我们快到到远望石了','我们确实快到远望石了').replace('轻声地经过一些突出的岩石','蹑手蹑脚地绕过几块突出的岩石');
 result[8].translation=result[8].translation.replace('游牧民族用它来远望','游牧民用它来眺望远处').replace('但他并不是真正在考虑这个','但他顾不上想这些').replace('站在中间','立在中央');
 result[9].translation=result[9].translation.replace('这个装置是一个笨拙的骨头、石头和其他赞无法从这个距离辨认的东西的混合物','那装置由骨头、石块和别的东西胡乱拼成。隔得太远，赞看不清其他东西是什么');
 result[10].translation=result[10].translation.replace('在莫布回来之前摧毁它','赶在莫布回来把它做完之前毁掉它');
 result[11].translation=result[11].translation.replace('我们需要很多摩擦','我们得靠摩擦聚集大量魔法能量');
 result[12].translation=result[12].translation.replace('搓着手创造魔法摩擦','搓着手用摩擦产生魔法').replace('他们的能量在他们周围闪烁和嗡嗡作响','能量在四周闪烁，还嗡嗡作响');
 result[13].translation=result[13].translation.replace('低下头','低头一看').replace('很具有攻击性','很凶').replace('随着步伐有节奏地点击着触角','触角随着步伐有节奏地发出咔嗒声');
 result[14].translation=result[14].translation.replace('再给维萨发送更多能量','再给维萨输送些能量').replace('弹了弹手指，然后消失在视线中','打了个响指，瞬间消失了');
 return result;
 }
 if(ep135){
 for(const row of result)row.translation=row.translation.replaceAll('游牧民族的人','游牧民').replaceAll('游牧者','游牧民');
 result[1].translation=result[1].translation.replace('那边传来魔法能量的涟漪','从那边传来一阵阵魔法能量');
 result[2].translation=result[2].translation.replace('看石','远望石').replace('蹲在一个大山丘的一侧，旁边有一个大而黑暗的洞','蹲在大山丘侧面一个黑漆漆的大洞旁');
 result[3].translation=result[3].translation.replace('她有麻烦了','她有危险').replace('在她的周围，遍地是数百只洞穴嘶虫','她周围的地面上密密麻麻爬着几百只洞穴嘶虫');
 result[4].translation=result[4].translation.replace('赞感觉到一阵寒意袭来','赞顿时浑身发冷').replace('那些洞穴嘶虫能到她那里吗','那些洞穴嘶虫够得着她吗').replace('还差一点','还够不着').replace('直接悬浮出来','直接用漂浮咒出来');
 result[5].translation=result[5].translation.replace('女孩？','小丫头？').replace('如果我有我所有的药水和材料','要是我的药水和材料都在手边');
 result[6].translation=result[6].translation.replace('组合各种成分','调配不同的材料');
 result[7].translation=result[7].translation.replaceAll('他们在','它们在').replace('它们在形成一个金字塔','它们在叠成金字塔');
 result[8].translation=result[8].translation.replace('着急着想办法','急着想出办法').replaceAll('强壮','结实');
 result[9].translation=result[9].translation.replace('很快，套索形成了一根长绳子','很快，几条套索接成了一根长绳');
 result[10].translation=result[10].translation.replace('如果我能到那里挂住，我就可以把绳子放给维萨','我要是能抓住那根钟乳石，就能把绳子放到维萨手边').replace('他自言自语地说','他一边想一边说');
 result[11].translation=result[11].translation.replace('如果你失手了怎么办','要是你没抓住呢').replace('不会摔得那么远','不会一直摔到底');
 result[12].translation=result[12].translation.replace('一个坚固的石头','一块结实的岩石').replace('疯狂地抓住滑溜的石头','拼命去抓滑溜溜的石头');
 result[13].translation=result[13].translation.replace('他毫无思考地喊道','他想都没想就喊了出来').replace('在下面的真空中反弹','碰到下面的真空，又反弹了回来').replace('砰！','砰的一声！');
 return result;
 }
 if(ep134){
 result[1].translation=result[1].translation.replace('第一个游牧民族','先开口的游牧民').replace('另一个游牧民族','另一个游牧民').replace('你的朋友几天来一直用他的魔法给我们找麻烦','你们的朋友这几天一直用魔法给我们找麻烦').replace('红发女孩','红魔法师女孩').replace('一个游牧民族的女人','一位游牧民女子').replace('你的朋友莫布已经这样做过了','你们的朋友莫布已经骗过我们了');
 result[3].translation=result[3].translation.replace('小心翼翼地看着赞','仔细打量赞').replace('然后她移动过来检查佩达和达布','然后她又过来打量佩达和达布');
 result[4].translation=result[4].translation.replace('立刻把他们解开','马上给他们松绑').replace('在小道稍远处的植物上吃草','在小路前面不远处啃草');
 result[5].translation=result[5].translation.replace('你们不应该露天待着，那里可能被莫布看到','你们别待在空旷处，莫布可能会看见你们').replace('你可以告诉我们他们的情况','跟我们说说你们的朋友吧');
 result[6].translation=result[6].translation.replace('六七个游牧民','六名游牧民').replace('找到他们之前不会休息','找到那两位之前绝不休息').replace('他们怎么找到他们','他们打算怎么找人');
 result[7].translation=result[7].translation.replace('但我们已经学会了弥补我们家乡不可预测和弱小的魔法','不过我们学会了别的办法，这里的魔法虽然弱，又不稳定，也难不倒我们').replace('如何解读风和声波','怎样从风和声音里辨认线索');
 result[8].translation=result[8].translation.replace('达布看起来很印象深刻','达布一脸惊叹').replace('但游牧者为什么称之为弱','可那位游牧民为什么说魔法很弱呢').replaceAll('游牧者','游牧民');
 result[9].translation=result[9].translation.replace('你的部落','你们部落').replace('杂散的能量','四处逸散的魔法能量');
 result[10].translation=result[10].translation.replace('看石','远望石').replace('用来观察远距离','用来眺望远处');
 result[12].translation=result[12].translation.replace('领袖','首领').replace('这一部分魔法界从来没有太多人','魔法界的这一带向来人烟稀少').replace('来维持生计','勉强维持温饱').replace('我们必须依靠自己的双脚，以及蹄兽的双脚来运输','出门只能靠双脚走路，或者骑蹄兽').replace('创造树木来遮荫','变出一棵树来遮阴');
 result[13].translation=result[13].translation.replace('游牧民族在说实话','游牧民说的是实话').replace('气喘吁吁的游牧民族','气喘吁吁的游牧民').replace('我们觉得你们的朋友找到了','我们可能找到你们的朋友了');
 return result;
 }
 if(ep133){
 result[0].translation=result[0].translation.replace('从岩石峡谷带到了更多的沙丘','带出乱石遍布的深沟，来到一片沙丘').replace('灌木树','矮小的树').replace('他们骑向那座山丘，起初是缓缓起伏的大部分是沙丘','他们朝那片山丘骑去，起初坡度平缓，到处是沙').replace('斜坡变得陡峭而岩石','山坡越来越陡，石头也越来越多');
 result[1].translation=result[1].translation.replace('一个红魔法师共享从格莉丝那儿飞来，几乎把赞从他的兽蹄怪上撞下去。她现在非常害怕','一股红魔法共享的冲击打中赞，差点把他从蹄兽背上撞下去。那是格莉丝传来的。她吓坏了');
 result[2].translation=result[2].translation.replace('红魔法师共享','红魔法共享').replace('关于分享的事','刚才收到共享的事').replace('你能告诉它是从哪里来的吗','你能感觉到是从哪边传来的吗');
 result[4].translation=result[4].translation.replace('如果只是因为孤独','如果只是因为一个人待着');
 result[5].translation=result[5].translation.replace('她看起来很焦虑。','她神色焦急。').replace('共享在引导我们的方向','共享指引的方向');
 result[6].translation=result[6].translation.replace('重重地跺打','重重地踏着').replace('佩达强撑着开玩笑说道','佩达勉强开了句玩笑');
 result[7].translation=result[7].translation.replace('他真的可能在寻找源头吗','他真的是来找魔法源头的吗').replace('赞试着笑一笑','赞想笑一笑自己刚说的话').replace('但他因为人太担心格莉丝，无法做到更多，只能咳嗽','但他太担心格莉丝了，结果只干咳了一声');
 result[8].translation=result[8].translation.replace('尖刺的植物依附其上，少数瘦弱的树木从土壤的缝隙中侧生出来','带刺的植物紧贴坡面，几棵瘦小的树从零星的土窝里斜着长出来');
 result[9].translation=result[9].translation.replace('赞的兽，显得很警觉，头抬得高高的','赞骑的那只警觉地高昂着头');
 result[10].translation=result[10].translation.replace('佩达大喊。她的兽突然跃起，耳朵竖了起来','佩达骑的蹄兽竖起耳朵，突然往前一蹿，吓得她叫出声来').replace('他们为什么会这样','它们为什么会这样');
 result[11].translation=result[11].translation.replace('他发出一声窒息的喊叫','他的说话声戛然而止，变成一声憋闷的惊叫').replace('把他的手臂紧紧绑在身旁','把他的胳膊紧紧勒在身体两侧').replace('那只脚兽','那只蹄兽').replace('坚硬的地面','满是石头的地面');
 result[12].translation=result[12].translation.replace('从他的眼角，赞看到他的两个朋友也处于同样的境地','赞用余光看见，两个朋友也遇到了同样的事').replace('又粗又壮','又粗又结实');
 result[13].translation=result[13].translation.replace('那人阴沉地说','那人沉着脸说').replace('你的朋友给我们带来了巨大的悲伤，而现在你必须死','你的朋友害我们受尽了苦。现在，你们必须死');
 return result;
 }
 if(ep132){
 result[1].translation=result[1].translation.replace('这没什么好奇怪的','果然如此').replace('每当他在没有专注于目的地的情况下进行瞬间转移时','每次瞬移时只要没专心想着目的地').replace('他认为这个沟是干燥的边疆地区最接近水的地方','在这片干旱的边疆，他猜这条干河沟已经最像有水的地方了');
 result[2].translation=result[2].translation.replace('岩石的沟渠并不像沙子那样柔软','落在满是石头的沟里，可不像落在沙地上那么软').replace('一棵生长在边缘的扭曲灌木','一丛长在沟边、枝条盘曲的灌木').replace('他就变得肮脏、疼痛，并且完全失去了信心','他就满身尘土、浑身疼痛，彻底泄了气');
 result[3].translation=result[3].translation.replace('也许施法没有完全按我预想的那样工作，但它还是有效的','刚才的瞬移虽然没把我送到预想的地方，但毕竟成功了').replace('使用魔法并不是不可能的事','这里并不是完全不能用魔法').replace('悬浮','漂浮');
 result[4].translation=result[4].translation.replace('同时也摩擦着自己的双腿','同时让两腿也互相摩擦').replace('边缘的沙滩','沟边的沙地');
 result[5].translation=result[5].translation.replace('刺痛了他的手臂和脸','叮得他胳膊和脸生疼').replace('准备施法','准备瞬移离开');
 result[6].translation=result[6].translation.replace('他原地跳舞，试图避免那些刺人的昆虫','他在原地蹦跳，想躲开那些会蜇人的虫子').replace('赞跪下来，开始挖掘','赞趴下去，手脚撑地，开始挖沙').replace('他一直挖到柔软、温暖的沙子里，直到几乎完全被覆盖','他钻进松软温热的沙里，直到几乎把全身都埋了起来');
 result[7].translation=result[7].translation.replace('这需要几次尝试，因为他的魔力在他能碰到正确的地方之前就消失了','他试了几次，因为手还没碰到被蜇的地方，魔力就消散了').replace('赞比以往任何时候都更渴了','赞渴得比刚才还厉害');
 result[9].translation=result[9].translation.replace('这部分是因为','有一部分原因是').replace('朝他走来','朝他过来').replace('在第一只后面慢跑','小跑着跟在后面');
 result[11].translation=result[11].translation.replace('我最后找到了一个小小的岩石高地','我落在一处不高的岩石崖上').replace('草长得挺干的','草都枯黄了');
 result[12].translation=result[12].translation.replace('骑着他们','骑着它们').replace('他把我们带到了这里','是它把我们带到这儿的').replace('他可以帮助我们','它可以帮我们').replace('他们可能也在附近','她们可能也在附近');
 return result;
 }
 if(ep131){
 assert(result[9].text.split('Its snakelike neck').length===2,'Episode 131 spelling anchor changed');
 result[9].text=result[9].text.replace('Its snakelike neck','Its snake-like neck');
 result[0].translation=result[0].translation.replace('维萨没有找到莫布的计划','维萨竟然没想好怎么找到莫布').replace('这是个奇怪的想法','这让他觉得很意外').replace('流动的沙子','松动的沙地');
 result[1].translation=result[1].translation.replace('我们在这里无法施法','我们在这里不能瞬移');
 result[2].translation=result[2].translation.replace('而不是与沙子作斗争','不用再费劲地在沙地上走');
 result[4].translation=result[4].translation.replace('一个微小的火花在她眼前爆炸','一小簇火花在她眼前炸开').replace('像源头吗','就像魔法源头吗');
 result[5].translation=result[5].translation.replace('我以为只有拉德诺想要找到源头的时候就已经很可怕了','我原以为光是拉德诺想找魔法源头，就已经够吓人的了').replace('马蹄声','蹄声').replace('带着大而黑的眼睛注视着人类','睁着又大又黑的眼睛打量着他们');
 result[6].translation=result[6].translation.replace('遮住眼睛想更清楚地看','用手遮住光，好看得更清楚').replace('这些动物的毛发是金色、棕色和黄色的多种颜色','这些动物的毛色有金色、棕色和黄色，深浅不一');
 result[7].translation=result[7].translation.replaceAll('他们','它们').replace('在流动的沙子中获得抓地力','在松软的沙地上踩得更稳');
 result[8].translation=result[8].translation.replaceAll('他们','它们').replace('整个兽群旋转过来，飞奔向沙地','整群蹄兽掉头，在沙地上飞奔而去');
 result[9].translation=result[9].translation.replace('也许他们','也许它们').replace('前方几步远','前方几十步远').replace('一个巨大的、不规则的头颅从地面破土而出','一个凹凸不平的巨型脑袋从沙地里猛冲出来').replace('它的蛇一样的脖子和沙子的颜色一样','它的脖子像蛇一样细长，颜色和沙子一样');
 result[10].translation=result[10].translation.replace('佩达喘息道','佩达倒吸了一口气').replace('当佩达突然停下时，差点撞上了她','佩达猛地刹住脚步，他差一点撞上她');
 result[11].translation=result[11].translation.replace('够了。','够把我们围住了。').replace('他低下头','他猛地低头躲开');
 result[12].translation=result[12].translation.replace('把她拉近其他人','把她拉回大家身边').replace('沙兽的多个肢体都朝他们移动','沙兽的几条腿同时向他们逼近');
 result[13].translation=result[13].translation.replace('别试着施法','别用瞬移').replace('当他和他的朋友们互相握住时','他一和朋友们拉住手');
 return result;
 }
 if(ep130){
 result[0].translation=result[0].translation.replace('他做到了','他已经这么做了').replace('竞选越长，拉德诺就有越多时间让人们更加激动','竞选拖得越久，拉德诺就越有时间煽动大家的情绪');
 result[2].translation=result[2].translation.replace('佩达促使他说','佩达劝他').replace('我们知道，她可能已经前往边疆了','说不定她已经动身去边疆了');
 result[3].translation=result[3].translation.replace('赞只是半心半意在听','赞没怎么听进去');
 result[4].translation=result[4].translation.replace('她放下了眼睛','她放下遥视眼').replace('我一直在监视她','我都会留意她的情况');
 result[5].translation=result[5].translation.replace('再次举起了眼睛','再次举起遥视眼').replace('赞急切地瞥了一眼。他惊讶地看到','赞迫不及待地朝遥视眼里看去。他倒吸一口气，只见');
 result[6].translation=result[6].translation.replace('我无法相信地牢里没有护盾咒语','难以置信，地牢居然没有护盾咒').replace('伸手去拿眼睛','伸手去拿遥视眼').replace('孩子们轮流用眼睛扫描城市','孩子们轮流用遥视眼查看城里的情况');
 result[7].translation=result[7].translation.replace('也许她真的在没有我们的情况下离开了','也许她真的丢下我们先走了').replace('朋友一只手在挠着辛','达布正用一只手给辛挠痒');
 result[8].translation=result[8].translation.replace('佩达抢过眼睛','佩达一把接过遥视眼');
 result[10].translation=result[10].translation.replace('和他们呆在一起','和它们待在一起').replace('但是他非常了解动物','但他很擅长照顾动物');
 result[12].translation=result[12].translation.replace('你和水有什么冤仇吗，赞','赞，你怎么老跟水过不去');
 result[13].translation=result[13].translation.replace('你们该来了','你们可算来了');
 return result;
 }
 if(ep129){
 result[0].translation=result[0].translation.replace('赞能感受到他们已降落在第一城','赞看得出他们已经到了第一城').replace('天上下着轻绿色的雨，为整个场景投下一层青柠色的光芒','淡绿色的雨落下来，给四周蒙上一层青柠色的光');
 result[2].translation=result[2].translation.replace('我在这里办事不会需要太长时间','我在这里要办的事很快就好');
 result[5].translation=result[5].translation.replace('当他清晰地看到时，眼睛瞪大了','等他看清时，不由得瞪大了眼睛');
 result[7].translation=result[7].translation.replace('访问王宫','进入王宫').replace('一个发光的墙壁','一道发光的墙');
 result[8].translation=result[8].translation.replace('你无法通过一个盾牌咒语阻止我们','一道护盾咒可拦不住我们').replace('孩子们看到，她似乎与卫兵争论','孩子们看着她，好像在跟卫兵争辩');
 result[9].translation=result[9].translation.replace('比他本想的声音大得多','声音比他想的要大得多');
 result[10].translation=result[10].translation.replace('啪！','扑通！').replace('特普洛家外的一个深水坑里','特普洛家门外排水沟的深水坑里');
 result[11].translation=result[11].translation.replace('辛在达布的头上跳舞，喷射出快乐的火焰','辛绕着达布的头欢快地飞舞，喷出火焰');
 result[12].translation=result[12].translation.replace('法拉把手扭在一起','法拉紧张地绞着双手').replace('我不相信我的父母偷了它','我敢肯定不是我爸妈偷的');
 return result;
 }
 if(ep128){
 result[0].translation=result[0].translation.replace('她重重走开','她气冲冲地走开');
 result[1].translation=result[1].translation.replace('我完成与莫布的事情后会回来找你们','我处理完莫布的事就回来接你们');
 result[2].translation=result[2].translation.replace('维萨的眉毛惊讶地挑了起来','维萨惊讶地挑起眉毛');
 result[3].translation=result[3].translation.replace('你们可能是对的','你或许需要帮忙').replace('但你也需要我们的帮助','但你没有我们帮忙也不行').replace('他们在阻止莫布恐怖的计划上比任何人做得都多','为了阻止莫布的可怕计划，他们比谁都尽力');
 result[4].translation=result[4].translation.replace('路上抓了更多的树枝和植物','路上摘了更多的树枝和植物');
 result[6].translation=result[6].translation.replace('一个迎接委员满脸笑容地朝他们跑来，但他们没有鼻子','一群人笑容满面地赶来迎接他们，可他们都没有鼻子').replace('如果你们允许下','如果你们同意');
 result[7].translation=result[7].translation.replace('你能否善意地照顾我的朋友们','能劳烦你们照顾一下我的朋友们吗');
 result[8].translation=result[8].translation.replace('赞在尼菲亚人不注意时对达布低声说','赞趁尼菲亚人没听见，低声对达布说').replace('遥远的边疆','边疆');
 result[9].translation=result[9].translation.replace('她们其中一人问','其中一人问').replace('他想到要在臭烘烘的尼菲亚待很长时间，不仅有点害怕','他一想到要在臭烘烘的尼菲亚待很久，就有点害怕').replace('有点害怕 。','有点害怕。');
 result[11].translation=result[11].translation.replace('国王和王后已经辞职并消失了','国王和王后已经退位，而且不见了');
 result[12].translation=result[12].translation.replaceAll('失踪的文物','失踪的遗物');
 return result;
 }
 if(ep127){
 result[0].translation=result[0].translation.replace('就再也看不到你们了','就再也见不到你们了').replace('这个让我们来了这里','这个把我们带到了这里').replace('老妇女抢过它','老妇人一把夺过戒指').replace('在她临走前，她把它作为最后的礼物给了我……','她把它作为最后一件礼物送给我，就在……');
 result[1].translation=result[1].translation.replace('我早该知道那个肮脏的家伙就是从我这里偷走它的人','我早该知道，是那个卑鄙的家伙偷了我的戒指').replace('明白发生了什么','明白了是怎么回事');
 result[2].translation=result[2].translation.replace('因为他是最近的持有者','因为最后是他拿着戒指');
 result[3].translation=result[3].translation.replace('朝附近的灌木走去','大步走向附近的灌木').replace('去那棵灰色树皮的肺树上，那里那棵','爬上那棵树，就是那棵灰色树皮的肺树');
 result[4].translation=result[4].translation.replace('用一块肺树的木头作为动力供应给注入器','用一块肺树木头给注入器提供能量').replace('赞悬浮到树顶','赞飘到了树顶').replace('魔法能量在他身边以刺痒的小爆发反弹','魔法能量一小阵一小阵地弹在他身上，痒痒的');
 result[5].translation=result[5].translation.replace('按照维萨的要求折断了树枝','按照维萨的要求折下了小枝条');
 result[6].translation=result[6].translation.replace('迅速叫道，飘了下来','立刻应声，又飘了下来');
 result[11].translation=result[11].translation.replace('给我们展示莫布','给我们看看莫布').replace('慢慢变成了莫布的幽灵般的影像','逐渐凝成莫布淡淡的影像');
 result[12].translation=result[12].translation.replace('我们没有看到足够的信息来知道他在哪里','这点线索还不够，我们找不出他在哪儿');
 return result;
 }
 if(ep126){
 result[0].translation=result[0].translation.replace('是还没有来到','是还没到');
 result[2].translation=result[2].translation.replace('她现在还安全。但','她暂时还安全。但');
 result[4].translation=result[4].translation.replace('从小屋中传来','从那些小屋那边传来');
 result[8].translation=result[8].translation.replace('把手指搓在一起','搓了搓手指');
 result[9].translation=result[9].translation.replace('我想知道我们下一步能否找到克罗诺斯','接下来能不能找到克罗诺斯').replace('抱歉让我分心了','抱歉，我走神了');
 result[11].translation=result[11].translation.replace('在没有减速的情况下飞过几个虫洞','没有减速地飞过几个虫洞');
 result[12].translation=result[12].translation.replace('大家等一下','大家抓紧').replace('赞呻吟着着重重摔倒了地上','赞闷哼一声，重重地摔在地上');
 result[13].translation=result[13].translation.replace('魔法能量的跳动','魔法能量的涌动').replace('并且快速移动','而且走得飞快');
 return result;
 }
 if(ep125){
 result[3].translation=result[3].translation.replace('我现在只希望我的丈夫正在远离第一城的地方旅行','幸好我丈夫现在正在离第一城很远的地方旅行');
 result[4].translation=result[4].translation.replace('我们希望这样保持下去','但愿她一直没事').replace('这个情况似乎不仅仅是关于失踪的遗物','这件事恐怕不只是遗物失踪那么简单');
 result[5].translation=result[5].translation.replace('我们可能能猜到','我们也许知道是谁').replace('但我们需要告诉你们一些事情','但有件事得告诉你们').replace('孩子们解释了与莫布发生的事情','孩子们解释了莫布逃脱的经过');
 result[6].translation=result[6].translation.replace('红魔法师在莫布逃离之前就已经被监禁了','莫布从你们手里逃脱之前，就已经有红魔法师被关起来了').replace('但他毫无疑问是有阴谋的','但他肯定在谋划什么').replace('而目前由于政治动荡，魔法界极其虚弱','而且政局动荡，魔法界现在很脆弱');
 result[7].translation=result[7].translation.replace('但我们不应该太高兴','但我们不该高兴得太早');
 result[8].translation=result[8].translation.replace('隐形咒','伪装咒').replace('我们有没有得到任何莫布的物品','我们能找到莫布用过的东西吗');
 result[9].translation=result[9].translation.replace('把它当作我们的聚焦物','把它当作施法的媒介');
 result[11].translation=result[11].translation.replace('在这种情况下，就是莫布','这次就是莫布').replace('是我们释放莫布的','是我们放走了莫布');
 result[13].translation=result[13].translation.replace('从当地人那里采购一些魔法物品','从当地人那里弄到一些魔法物品');
 return result;
 }
 if(ep124){
 result[0].translation=result[0].translation.replace('王宫里谁在负责','王宫里谁说了算');
 result[1].translation=result[1].translation.replace('他要求道','他追问道');
 result[5].translation=result[5].translation.replace('我们可以有一点私人空间吗','能让他们单独说几句话吗');
 result[7].translation=result[7].translation.replace('放松点，伙计们','稍息，各位').replace('拉德诺在牢房中来回走动','拉德诺沿着一排牢房来回走动');
 result[8].translation=result[8].translation.replace('立刻联合起来','立刻联手');
 result[9].translation=result[9].translation.replace('如此美好的果实，啊！在这里咀嚼时幸福陪伴。’','啊，多好的果实！嚼上一口，便觉欢喜。');
 result[10].translation=result[10].translation.replace('监狱生活终于让他的脑子崩溃了吗','是坐牢把他弄糊涂了吗');
 result[11].translation=result[11].translation.replace('守卫把他们送了出去','守卫用魔法把他们送到了外面');
 result[12].translation=result[12].translation.replace('这是一个首字母缩略词','这是个首字母暗号').replace('这首诗每个单词的首字母是','英文诗句里每个词的首字母连起来是').replace('萨法舱','萨法，舱口').replace('特普洛家里的舱口','特普洛家舱口下面');
 result[14].translation=result[14].translation.replace('向下低头进入下面的黑暗','把自己往下放，探进下面的黑暗');
 return result;
 }
 if(ep123){
 result[1].translation=result[1].translation.replace('我们应该更经常让他融入我们','我们本该多让他参加家里的活动');
 result[5].translation=result[5].translation.replace('她把他留在一个无人居住的世界里，让自己把斯凯利亚人转移到他们的新家','她把他困在一个无人居住的世界里，自己去把斯凯利亚人转移到他们的新家');
 result[12].translation=result[12].translation.replace('抓到了一个吞食鱼','抓到了一条吞食鱼');
 result[13].translation=result[13].translation.replace('告诉人们莫布在外面游荡','告诉别人莫布已经逃出来了');
 result[15].translation=result[15].translation.replace('如果有人有计划，我愿意付出一切去实现它','只要有人有办法，我就愿意尽一切努力帮忙');
 return result;
 }
 if(ep122){
 result[2].translation=result[2].translation.replace('最大的守卫','最高大的守卫');
 result[5].translation=result[5].translation.replace('但他也不想进监狱','但他也不想进地牢');
 result[6].translation=result[6].translation.replace('我对那个恶霸可没有忠诚可言','我可不效忠那个恶霸').replace('跟虫树区的树一样扭曲','跟苦艾树一样歪');
 result[8].translation=result[8].translation.replace('但有一些东西连她都不愿意帮助莫布','但有些东西连她都不肯帮莫布弄来');
 result[10].translation=result[10].translation.replace('佩达皱着眉头说：','佩达皱着眉头。').replace('马夫眨了眨眼','"什么？"马夫眨了眨眼').replace('魔法锁链','魔法镣铐').replace('我只是用它来欺骗那些卫兵了','我只是用它来骗过那些卫兵');
 result[11].translation=result[11].translation.replaceAll('锁链','镣铐');
 result[12].translation=result[12].translation.replace('我仍然会帮助你逃跑','我还是会帮你们逃出去').replace('他对马夫在得到自己想要的东西之前就释放了他们而感到惊讶','他没想到马夫在问出答案前就放了他们');
 const ends=[1,3,4,5,6,7,8,9,10,11,12,13,14,15,16];let start=0;
 return ends.map(end=>{const g=result.slice(start,end);start=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep121){
 result[0].translation=result[0].translation.replace('赞叹了口气','赞轻轻叹了口气');
 result[3].translation=result[3].translation.replace('你们的父母和博兹','你的父母和博兹');
 result[10].translation=result[10].translation.replace('利用它赋予自己巨大的力量','用它给自己增强了力量');
 result[11].translation=result[11].translation.replace('因为他从我们这里偷走了导航器，我们花了一些时间','他偷走了我们的导航器，耽误了我们不少时间');
 result[13].translation=result[13].translation.replace('但那人的抓得非常牢固','但那人抓得很紧');
 result[14].translation=result[14].translation.replace('当日国王、王后和维娜派人将他父母匆匆带往那个重要会议时，这名男子就在现场','赞生日那天，国王、王后和维娜匆匆带他父母去参加那个重要会议，这名男子就在他们身边');
 return result;
 }
 if(ep120){
 result[5].translation=result[5].translation.replace('卷入旋涡','卷入漩涡');
 result[10].translation=result[10].translation.replace('但赞恩欣慰','但赞欣慰');
 result[12].translation=result[12].translation.replace('你不能召唤单独的虫洞','你不能单独召唤某个虫洞').replace('带着一个药水来过','带着一瓶药水来过');
 return result;
 }
 if(ep119){
 result[0].translation=result[0].translation.replace('他潜入昏暗的深海','他潜进浑浊的海水里').replace('当他游到时','等他游到佩达身边时');
 result[1].translation=result[1].translation.replace('长年独居让我体力不支了','独自待了太久，没力气了');
 result[2].translation=result[2].translation.replace('佩达摩擦着设备','佩达搓了搓导航器').replace('几只吞食鱼','几条吞食鱼').replace('导航器拉动了一下','导航器忽然往前一拽');
 result[3].translation=result[3].translation.replace('帮助那些东西找零食','给那些家伙送点心');
 result[6].translation=result[6].translation.replace('埃洛听起来对漩涡没有什么感觉','埃洛的语气平淡，听不出有多惊讶');
 result[7].translation=result[7].translation.replace('我一直想去参观','我一直想去看看');
 result[10].translation=result[10].translation.replace('没有听见你说','没听清你刚刚说的名字');
 result[13].translation=result[13].translation.replace('赞困惑地看着','赞看得一头雾水');
 result[14].translation=result[14].translation.replace('聪明得让人担心','聪明过头了，对你们可没什么好处');
 return result;
 }
 if(ep118){
 result[0].translation=result[0].translation.replace('我们当然回来','我们当然会来');
 result[4].translation=result[4].translation.replace('是个吞食鱼','是一条吞食鱼');
 result[5].translation=result[5].translation.replaceAll('感到苦涩','心里不好受').replace('埃洛听起来很苦涩','埃洛的语气里满是怨气');
 result[8].translation=result[8].translation.replace('赞被口袋里的导航器吸引住了，跳动了一下','赞忽然感觉口袋里的导航器跳了一下');
 result[9].translation=result[9].translation.replace('一个吞食鱼','一条吞食鱼').replace('导航器跳跃','导航器跳动');
 result[10].translation=result[10].translation.replace('对赞来说，似乎并没有特别暴风雨的迹象','赞倒没看出暴风雨要来的迹象');
 result[13].translation=result[13].translation.replace('他咕噜咕噜叫着','他呛得咕噜作响');
 return result;
 }
 if(ep117){
 result[0].translation=result[0].translation.replaceAll('红色委员会','红魔法师委员会');
 result[2].translation=result[2].translation.replace('多久？','还有多久？').replace('他语气坚定说','他语气坚定地说');
 result[5].translation=result[5].translation.replaceAll('斯凯莉亚','斯凯利亚');
 result[6].translation=result[6].translation.replace('有什么东西','有个大家伙').replace('小标签','小拉片');
 result[7].translation=result[7].translation.replace('都爬在船上的','都爬上船的').replace('我的乌格莓酱没了','我的乌格莓酱被水冲掉了');
 result[8].translation=result[8].translation.replace('四方之内','放眼望去').replace('一些果酱会留在我们的指甲底下','乌格莓酱还留在指甲缝里');
 result[9].translation=result[9].translation.replace('他擦了擦导航器','他搓了搓导航器').replace('船上有东齐拉了一下','像是有什么东西拉了小船一下');
 result[10].translation=result[10].translation.replaceAll('一个吞食鱼','一条吞食鱼');
 result[11].translation=result[11].translation.replace('两个吞食鱼','两条吞食鱼');
 result[13].translation=result[13].translation.replace('海浪的喷雾','飞溅的浪花');
 return result;
 }
 if(ep116){
 result[0].translation=result[0].translation.replace('我从来不能使用魔法','我本来就不会用魔法');
 result[2].translation=result[2].translation.replace('用他的非魔法感官尝试找到回到虫洞的路','靠自己的感官找回虫洞，不用魔法').replace('赞告诉其他人','赞小声告诉其他人');
 result[3].translation=result[3].translation.replace('你找到了它达布，我们真幸运','达布，幸好你找到了虫洞');
 result[5].translation=result[5].translation.replace('就抓住我们经过的第一个世界','就从前面碰到的第一个虫洞出去吧');
 result[7].translation=result[7].translation.replace('但我想我们得尽量适应，直到休息好','不过我们得先在这里将就一下，等休息好了再走');
 result[9].translation=result[9].translation.replace('比以往任何时候都更高兴','一下子更高兴了');
 result[12].translation=result[12].translation.replace('散播兽','散射兽');
 result[15].translation=result[15].translation.replace('或者说他能听见？','可他会不会听得见呢？').replace('脸色立刻变得明亮起来','脸上立刻露出喜色');
 return result;
 }
 if(ep115){
 result[0].translation=result[0].translation.replace('你说的没错','你说得没错');
 result[2].translation=result[2].translation.replace('期待着扑入暴风雨中的斯凯利亚水域','以为会掉进斯凯利亚波涛汹涌的水里').replace('相反，他落在了湿润的地面上','结果他落在了湿漉漉的地上');
 result[4].translation=result[4].translation.replace('在漩涡中保持清醒','光是在漩涡里保持清醒');
 result[7].translation=result[7].translation.replace('我一直在关注斯凯利亚的吞食鱼','我当时在想着斯凯利亚的吞食鱼');
 result[11].translation=result[11].translation.replace('我在想那棵歪树是否也移动了。我们可能无法找到虫洞了','不知道刚才的魔法有没有让那棵歪树也移位。没了那棵树，我们可能就找不到虫洞了');
 result[12].translation=result[12].translation.replace('她擦了擦导航器','她搓了搓导航器');
 result[13].translation=result[13].translation.replace('再次擦了擦导航器','又搓了搓导航器').replace('深邃而杂乱的森林','茂密、枝蔓交错的森林');
 return result;
 }
 if(ep114){
 result[2].translation=result[2].translation.replace('我习惯做一个虚无者','我已经习惯当个虚无者了');
 result[3].translation=result[3].translation.replace('这个来源是否真实','源头是不是真的存在').replace('如果起源在洞穴里','如果源头就在洞穴里');
 result[6].translation=result[6].translation.replace('虫洞不太明显','虫洞看不见');
 result[8].translation=result[8].translation.replace('哦，你在那儿吗','哦，你们也去了啊').replace('他透过这个男人向外看，看到帐篷里','他越过那人的肩头，往帐篷里瞧。帐篷里').replace('是的，这是我温暖的家','是啊，这里就是我的小窝');
 result[9].translation=result[9].translation.replace('格莉丝在朝树的方向看去，紧张地说','格莉丝紧张地朝那棵树瞥了一眼');
 result[10].translation=result[10].translation.replace('拉德诺为获取它多出了很多个人牺牲','拉德诺费了好大的劲才把它弄到手');
 result[11].translation=result[11].translation.replace('被压平的船','放了气的船');
 result[12].translation=result[12].translation.replace('一个掉进水里的世界，没有什么魔法','那个快被淹没、魔法又很弱的世界');
 return result;
 }
 if(ep113){
 result[3].translation=result[3].translation.replace('我在沼泽底的图书馆里看到过一本旧书里提到过它','我在沼泽底图书馆的一本旧书里读到过这个咒语');
 result[5].translation=result[5].translation.replace('原来玛莉说得是对的','原来玛莉说对了');
 result[8].translation=result[8].translation.replace('没有魔法也能活起来的船','不用魔法也能自动成形的船').replace('拉了一个小标签','拉了一下小拉片');
 result[9].translation=result[9].translation.replace('为自己的利益保留遗物','为自己囤着这些遗物');
 result[13].translation=result[13].translation.replace('源头是所有魔法的来源','魔法界的魔力都来自源头').replace('这是我们世界本土魔法力量的来源','我们这个世界本身的魔力就是从那里来的');
 return result;
 }
 if(ep112){
 result[1].translation=result[1].translation.replace('他对佩达的勇气感到印象深刻','他佩服佩达的勇气');
 result[2].translation=result[2].translation.replace('又一次。','我们上次已经这么干过了。');
 result[5].translation=result[5].translation.replace('就绝不可能允许我峨嵋你','他们就绝不会同意').replace('对他的其他事情非常担心','已经在为别的事操心了');
 result[6].translation=result[6].translation.replace('我们可能能救出','我们或许能救出');
 result[7].translation=result[7].translation.replace('在选举之后安全地保存这些遗物','把遗物保管好，直到选举结束');
 result[10].translation=result[10].translation.replace('真有趣。','派对挺好玩的。');
 result[15].translation=result[15].translation.replace('然后萨法给她打了电话，她过去听请示','萨法随后叫住她，她就过去听萨法交代事情').replace('让我们开始吧','瞬间转移');
 return result;
 }
 if(ep111){
 result[1].translation=result[1].translation.replace('愤怒地唠叨并喷出火焰','一边生气地吱吱叫，一边喷火').replace('对不起，孩子','对不起，小家伙');
 result[6].translation=result[6].translation.replace('我以为斯凯利亚人只有弱小的魔法能力','我以为斯凯利亚人的魔法很弱');
 result[10].translation=result[10].translation.replace('直到新的投票进行完毕','直到举行新一轮投票');
 result[12].translation=result[12].translation.replace('宣布她的候选资格了','宣布参选了').replace('如果没有人和她竞争，她很容易获胜','她会轻松获胜，尤其是没人和她竞选的话');
 result[14].translation=result[14].translation.replace('政府事物','政府事务');
 result[15].translation=result[15].translation.replace('如果大人们帮不了我们','如果大人们帮不了我们去救埃洛');
 const ends=[1,2,3,4,5,7,8,9,10,11,12,13,14,15,16];let start=0;
 return ends.map(end=>{const g=result.slice(start,end);start=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep110){
 result[0].translation=result[0].translation.replace('都很享受','都玩得很开心').replace('第一城市','第一城');
 result[3].translation=result[3].translation.replace('她伸手去摸那件看不见的东西，感觉它','她伸手把那件看不见的东西摸了个遍').replace('总是做这个','你总会做这种灯');
 result[4].translation=result[4].translation.replace('空气莓果饮料','空气莓果汁');
 result[11].translation=result[11].translation.replace('当他们降落时','他们一落地');
 result[13].translation=result[13].translation.replace('另一个神秘的共享猛然抓住了赞','又一道神秘的共享突然袭来，赞一下子被卷了进去');
 return result;
 }
 if(ep109){
 result[11].translation=result[11].translation.replace('不知道生生了什么事','不知道发生了什么事');
 result[13].translation=result[13].translation.replace('红色势力','红魔法师群体');
 return result;
 }
 if(ep108){
 result[7].translation=result[7].translation.replace('更多粉丝人来找我们','更多粉丝来找我们');
 result[9].translation=result[9].translation.replace('挥舞着一面五颜六色的标志','挥着一块彩色标语牌').replace('只对佩达微微一笑','只勉强对佩达笑了一下');
 result[3].translation=result[3].translation.replace('我分不清他们来自哪里','我不知道这些共享是谁发来的');
 const ends=[1,2,3,4,5,6,7,8,9,10,12,13,14,15];let start=0;
 return ends.map(end=>{const g=result.slice(start,end);start=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep107){
 result[4].translation=result[4].translation.replace('他变出了一些小吃','赞变出了一些小吃');
 result[11].translation=result[11].translation.replace('轻轻抚摸着龙的鳞片头部','轻轻挠了挠辛长满鳞片的脑袋');
 result[13].translation=result[13].translation.replace('变出了一个床','变出了一张床').replace('处理特普洛那只坏脾气的鹅','和特普洛那只坏脾气的鹅打交道');
 return result;
 }
 if(ep106){
 result[7].translation=result[7].translation.replace('"我知道他在哪里。"赞感到一阵恶心。','“我知道他在哪儿。”赞心里一阵不安。');
 result[13].translation=result[13].translation.replace('他刚在这里注册','他刚入学');
 const ends=[1,2,3,4,6,7,8,9,10,11,12,13,14,15];let start=0;
 return ends.map(end=>{const g=result.slice(start,end);start=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep105){
 const b=result[8];assert(b.translation.includes('拉德诺的照片扩展开来。赞快速地滚动着照片。'),'Reviewed episode 105 image anchor changed');b.translation=b.translation.replace('拉德诺的照片扩展开来。赞快速地滚动着照片。','拉德诺的照片放大到占满屏幕。赞很快就划过了照片。');
 result[10].translation=result[10].translation.replace('空虚者','虚无者');
 const ends=[1,2,3,4,5,6,7,8,10,11,12,13,14,15];let start=0;
 return ends.map(end=>{const g=result.slice(start,end);start=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep104){
 const row=result[7];assert(row.translation.includes('不过他们有点过于保护格莉丝。'),'Reviewed episode 104 translation anchor changed');row.translation=row.translation.replace('不过他们有点过于保护格莉丝。','至少他们好像挺喜欢达布的。不过他们有点过于保护格莉丝。');
 const b=result[2];assert(b.translation.includes('这股怨气让她非常不安。'),'Reviewed episode 104 addition anchor changed');b.translation=b.translation.replace('，让局势更危急了','').replace('，这股怨气让她非常不安','');
 const ends=[1,2,3,4,5,6,7,8,9,10,11,13,14,15];let start=0;
 return ends.map(end=>{const g=result.slice(start,end);start=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep103){
 const replace=(panel,from,to)=>{const row=result[panel-1];assert(row.translation.includes(from),'Reviewed episode 103 anchor changed');row.translation=row.translation.replace(from,to);};
 replace(5,'这让我们保持忙碌。','这工作可有得忙了。');
 replace(6,'消息飞蛾','传信飞蛾');
 replace(12,'我们认为它可能能让人们更容易地在漩涡中导航。','我们觉得它或许能让人更容易在漩涡中辨别方向。');
 replace(14,'有点紧张，也感到印象深刻','既惊叹，又有点紧张');
 replace(15,'他停下脚步','他话说到一半就停住了');
 replace(15,'她看着飞蛾说道','她扫了一眼飞蛾的翅膀，说道');
 replace(15,'回家看我的小表弟们','回家照看小表亲们');
 return result;
 }
 if(ep102){
 for(const [i,en,oldText,newText] of [[0,"message moth","消息飞蛾","传信蛾"],[0,"Zing","辛","齐恩"],[3,"note window","备注窗口","记录窗口"],[6,"note window","便条窗","记录窗口"],[8,"message moth","滑手进他的口袋里查看信息飞蛾","把手伸进口袋，确认传信蛾还在"],[9,"Red Council","红色委员会","红魔法师委员会"],[9,"catalog the relics","整理遗物","给遗物编目录"],[10,"First City Flash","第一城市快报","第一城快报"],[13,"Void rights movement","虚无者权力运动","虚无者权利运动"],[13,"tossed to Zing","辛","齐恩"],[14,"speaking to the crowd","对观众讲话","公开演讲"]]){
  const row=result[i];
  assert(row.text.toLowerCase().includes(en.toLowerCase())&&row.translation.split(oldText).length===(i===0&&oldText==='辛'?4:2),'Episode 102 translation anchor changed: '+i);
  row.translation=row.translation.replaceAll(oldText,newText);
 }
 return result;
 }
 if(ep101){
 for(const [i,en,oldText,newText] of [[1,"head exploded","头部因剧痛而爆炸般疼痛","头疼得像要炸开一样"],[2,"humorless laugh","一声短促而无趣的笑声","一声短促的冷笑"],[3,"missed your business","我很怀念你的生意","我还挺怀念和你做生意的"],[7,"decorative fountain","装性喷泉","装饰喷泉"],[9,"Zing flew out","辛","齐恩"],[9,"chattered","喋喋不休的声音","一阵叽叽喳喳的叫声"],[10,"Zing started","辛","齐恩"],[11,"tossing Zing","辛","齐恩"],[11,"message moth","给父母发一条信息","用传信蛾给父母捎个信"],[12,"grab Zing","辛","齐恩"],[12,"diving to shoot","俯身去向一只路过的翻飞虫喷出火焰","俯冲下去，朝一只飞过的翻飞虫喷火"],[13,"grabbed Zing by the wing","抓住了新的翅膀","抓住了齐恩的翅膀"],[13,"Zing yanked","辛","齐恩"],[13,"Zap!",";嗖","嗖"],[14,"message moth","信息飞蛾","传信蛾"],[14,"Zing saw","辛","齐恩"],[15,"Zing, stop","辛","齐恩"],[15,"scrawled on one wing","在一只翅膀上看到几个人名","看到飞蛾一边翅膀上潦草地写着几个名字"],[15,"come from his friends","这只蛾子是来自沼泽底的朋友们发送来的！","是沼泽底的朋友们给他捎信来了！"]]){
  const row=result[i];
  assert(row.text.toLowerCase().includes(en.toLowerCase())&&row.translation.split(oldText).length===(oldText==='辛'&&i===9?3:oldText==='辛'&&i===12?4:2),'Episode 101 translation anchor changed: '+i+' '+en);
  row.translation=row.translation.replaceAll(oldText,newText);
 }
 return result;
 }
 if(ep100){
 for(const [i,en,oldText,newText] of [[0,"Magica was","魔法即将被毁灭","魔法界就要被毁了"],[1,"mice's feeding","因为喂食老鼠而处在身体虚弱的状态","因为记忆被老鼠啃过，身体还很虚弱"],[2,"hoping he was right","希望他对接下来会发生的事情是正确的","希望接下来发生的事如他所料"],[4,"powerful in large amounts","大量的能量在少量时是无害的","同一种能量，聚在一起威力很大，分成小股就不会伤人"],[5,"shackled to her","莫布被锁链绑住了","莫布就被锁链铐在了她身边"],[8,"deserve the fate","真的值得维萨为他设想的命运吗","真的该落到维萨打算给他的下场吗"],[9,"Skellia","斯凯莉亚","斯凯利亚"],[9,"rubbed the creature's ears","维萨等着达布在抚摸那个生物的耳朵，然后递给她。","维萨等达布揉完米比特的耳朵，把它交给她。"],[10,"going to do with him","你打算对他说什么？","你打算怎么处置他？"],[11,"Zing was circling","辛正在头顶上环绕","齐恩正在他们头顶盘旋"],[11,"sorted through the wormholes","开始寻找虫洞","开始一个个辨认虫洞"],[15,"Zing's fiery breath","辛的火焰","齐恩喷出的暖气"]]){
  const row=result[i];
  assert(row.text.toLowerCase().includes(en.toLowerCase())&&row.translation.split(oldText).length===(i===9&&oldText==='斯凯莉亚'?3:2),'Episode 100 translation anchor changed: '+i);
  row.translation=row.translation.replaceAll(oldText,newText);
 }
 return result;
 }
 if(ep99){
 for(const [i,en,oldText,newText] of [[1,"have them back","你可以再次拥有他们。","你就可以把他们领回去了。"],[2,"watch them forget everything","他无法忍受在及时找到他们后，却看到他们忘记一切的想法。","刚找到父母，就要眼睁睁看他们忘掉一切，他受不了。"],[4,"Any memories","你能想起任何记忆。","能想起什么就想什么。"],[4,"only two of my parents","只有我的父母有两个","我爸妈只有两个人"],[5,"moments to live","只能活几分钟","活不了多久"],[7,"intoned","维萨同时说道。","维萨同时念道。"],[8,"ricocheted","四处反弹在房间里","在房间里四处反弹"],[10,"nibbled away","它们只是这里那里啃了一些。","它们只是东啃一点，西啃一点。"],[12,"fizzling away","但它很快停止，逐渐消失了。","可咒语还没碰到机器就消散了。"]]){
  const row=result[i];
  const english=i===2?result[1].text+' '+row.text:row.text;
  assert(english.toLowerCase().includes(en.toLowerCase())&&row.translation.split(oldText).length===2,'Episode 99 translation anchor changed: '+i);
  row.translation=row.translation.replace(oldText,newText);
 }
 for(const i of [14,1]){
  result[i]={...result[i],text:result[i].text+' '+result[i+1].text,translation:result[i].translation+' '+result[i+1].translation};
  result.splice(i+1,1);
 }
 return result;
 }
 if(ep98){
 for(const [i,en,oldText,newText] of [[1,"every wormhole in Rood","将所有虫洞召唤到我身边","将鲁德的所有虫洞召唤到我身边"],[2,"overwhelmed","每一个虫洞以及所有世界","通往各个世界的虫洞"],[4,"Zing flying","辛飞得太近","齐恩飞得太近"],[5,"shackled together","他们的手臂和腿被锁住","他们的手脚被镣铐锁在一起"],[8,"hundreds of them","成百上千","成百只"],[9,"cave crawlers","小而颜色鲜艳的洞穴爬行者","个头小小、色彩鲜艳的洞穴爬虫"],[10,"They help people","他们","它们"],[11,"having all their memories devoured","他们现在忙着——让他们的记忆被吞噬。","他们现在正忙着呢——他们的记忆正在被一点点吃光。"],[11,"overridden that instinct","覆盖了这种本能","压制了这种本能"],[12,"feeble brains","巨魔微弱的脑袋","巨魔不灵光的脑袋"],[12,"already had these two","此外，我已经把这两个当作我的囚犯了。","再说，这两个人早就落到我手里了。"],[15,"old home of Wormwood","维萨虫树区的旧家","维萨的故乡虫树区"]]){
  const row=result[i];
  assert(row.text.toLowerCase().includes(en.toLowerCase())&&row.translation.split(oldText).length===(i===10?6:2),'Episode 98 translation anchor changed: '+i);
  row.translation=row.translation.replaceAll(oldText,newText);
 }
 return result;
 }
 if(ep97){
 for(const [i,en,oldText,newText] of [[0,"tiny frozen woman","小小的冰冻女人","被冻住的娇小女子"],[1,"Zing bounded","辛跳过来","齐恩跳了过来"],[2,"Good job, Zing","辛","齐恩"],[7,"long enough","他有了足够时间切下了剩下的角。","趁机切下了剩下的那只角。"],[10,"width of a dragon's scale","那个身影擦过他的脸颊，差点就碰到了他。","那东西擦着他的脸飞过，只差一片龙鳞那么薄就碰到他了。"],[10,"sharp blade for a snout","嘴部像刀刃一样锋利","口鼻处长着利刃"],[11,"Splash","嗖！啪！","嗖！扑通！"],[15,"I think I know","我知道。","我想我知道。"],[16,"home world","来自他家园的囚犯","来自他故乡世界的囚犯"]]){
  const row=result[i];
  assert(row.text.toLowerCase().includes(en.toLowerCase())&&row.translation.split(oldText).length===(i===2?4:2),'Episode 97 translation anchor changed: '+i);
  row.translation=row.translation.replaceAll(oldText,newText);
 }
 return result;
 }
 if(ep96){
 for(const [i,en,oldText,newText] of [[4,"scatter beast","一个散射野兽","一只散射兽"],[5,"with a shudder","他打了个寒战。","他心里这么想着，不禁打了个寒战。"],[6,"Zing","辛","齐恩"],[8,"Zing landed","辛降落","齐恩降落"],[10,"except Zing","除了辛","除了齐恩"],[12,"looks real","真得很现实","看起来真的像活的一样"],[12,"glanced at Zing","赞叹了口气，然后看向辛。","赞叹了口气，转头看向齐恩。"],[15,"A tiny woman","一个小女人","一位身材娇小的女子"]]){
  const row=result[i];
  assert(row.text.toLowerCase().includes(en.toLowerCase())&&(i===6?row.translation.split(oldText).length===5:row.translation.split(oldText).length===2),'Episode 96 translation anchor changed: '+i);
  row.translation=row.translation.replaceAll(oldText,newText);
 }
 for(const i of [10,8]){
   result[i]={...result[i],text:result[i].text+' '+result[i+1].text,translation:result[i].translation+' '+result[i+1].translation};
   result.splice(i+1,1);
 }
 return result;
 }
 if(ep95){
 for(const [i,en,oldText,newText] of [[1,"The Shield must","这个盾牌","这个护盾"],[2,"backup plan","兽发出了一声愤怒的嚎叫。","野兽又发出一声愤怒的嚎叫。"],[5,"magic sensors","最后不让他不知道我们在这里。","最好别让他知道我们来了。"],[6,"effective guards","它们做的守卫虽然粗糙，但很有效。幸好他们并不是很聪明。","它们当守卫虽然笨拙，却很管用。幸好它们不太聪明。"],[7,"fish scales","房间的门口。\" \"","房间的门口。\""],[7,"Zing, quick","快点，辛！","快点，齐恩！"],[8,"Whistling","辛鸣唱着向前飞去。","齐恩吹着口哨朝前飞去。"],[8,"rounded","辛已经追上了。","齐恩已经追上了。"],[9,"lost them","我想我们甩掉他们了。","\"我想我们甩掉它们了。"],[9,"Zing chirped","辛鸣叫着","齐恩鸣叫着"],[13,"Honk!","嗡！嗡！","嘎！嘎！"],[16,"How do we fight","我们该如何对付这个它？","我们该怎么对付它？"],[16,"around a corner","他们转过一个街角","大家拐过走廊的拐角"]]){
  const row=result[i];
  assert(row.text.toLowerCase().includes(en.toLowerCase())&&row.translation.split(oldText).length===2,'Episode 95 translation anchor changed: '+i+' '+en+' '+row.text+' '+row.translation);
  row.translation=row.translation.replace(oldText,newText);
 }
 return result;
 }
 if(ep94){
  for(const [i,en,oldText,newText] of [[0,"Zann echoed","赞回声说道","赞重复道"],[0,"from its home on Narakan","从纳拉坎的家中运输过来的","从它的老家纳拉坎带过来的"],[1,"sizzled on the stone bridge","发出噼噼声","发出滋滋声"],[3,"Zing flew","辛喷着","齐恩喷着"],[3,"Zing, no","辛，不要","齐恩，不要"],[3,"Zing barely escaped","辛只能勉强逃脱","齐恩险险躲开"],[3,"zap away","我们得逃走","我们得瞬间转移"],[7,"ear-rubbing","耳朵摩擦的效果","揉米比特耳朵的效果"],[9,"The Beast is coming for you guys","野兽来了，你们快跑！","野兽冲你们来了！"],[10,"bruise to heal later","他肯定会有一个淤伤要处理","他的肩膀肯定会青一块，回头还得治"],[11,"herding us back toward itself","它正在把我们赶回去","它正把我们赶到它跟前"],[12,"Zing was hiding","辛躲在","齐恩躲在"],[13,"door is bolted shut","门被锁死了","门闩上了"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 94 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep93){
  for(const [i,en,oldText,newText] of [[0,"Zing flew overhead","辛飞过头顶","齐恩从头顶飞过"],[2,"the thought that they might","听到他们可能如此接近自己","一想到父母可能就在眼前"],[7,"It squawked and leaped back","跳了回来","往后一跳"],[8,"never felt anything like it","赞从未有这样的感受过","赞从来没有过这种感觉"],[9,"Zing wasn't far behind","辛不远处也跟在她身后","齐恩就在她身后不远处"],[10,"her grip was weakening","她的抓握力量正在减弱","她快抓不住了"],[10,"he rolled his eyes","但他眼球转动到足够远以看到正在发生的事情","只好尽力往旁边看，才看清发生了什么"],[13,"don't have any magic","我没有任何魔法可以让米比特影响我。","我身上没有魔法，米比特的能量也就影响不到我。"],[13,"Zing flew toward Darb","辛飞向达布","齐恩飞向达布"],[13,"Down, boy","下去，小男孩。","下来，乖孩子。"],[14,"security guard","莫布的保安","莫布的守卫"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 93 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  // Match the one known typo in the immutable published English track, only after official text equality.
  const anchor='toward the dizzying drop-off';
  assert(result[9].text.split(anchor).length===2,'Episode 93 exact VTT typo anchor changed');
  result[9].text=result[9].text.replace(anchor,'toward he dizzying drop-off');
  return result;
 }
 if(ep92){
  for(const [i,en,oldText,newText] of [[0,"lots of times","我好几次都碰过那块石头。","那块石头我碰过好多次了。"],[3,"The source","你是说赞的父母？","你说的讯息源，是指赞的父母？"],[4,"back with his prisoners","如果莫布带着他的囚徒回来了","如果莫布回到关押囚犯的地方了"],[5,"stood his ground","但他站稳了脚跟。","但他没有退让。"],[8,"from his vision","他视野中那个矮小、害怕的女人","幻象里那个身材矮小、神情惊恐的女人"],[10,"stayed undiscovered","鲁德长时间的未被发现的原因","鲁德这么久都没被发现的原因"],[11,"incoming wormhole","一个进口虫洞","一个能进来的虫洞"],[11,"very unpredictable","它非常不稳定。","它什么时候出现，很难说。"],[13,"Darb wondered","达布想知道。","达布纳闷道。"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 92 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep91){
  for(const [i,en,oldText,newText] of [[2,"slimy and breathless","她满身泥泞","她浑身黏糊糊的"],[4,"A buzz of magic energy","一道魔法能量的嗡嗡声瞬间围绕着维娜。","魔法能量嗡嗡作响，短暂地围住了维娜。"],[5,"How did you end up","你是怎么和莫布在一起的","你怎么落到莫布手里的"],[8,"than someone like Tok or Teplo","这使得莫布比托克或特普洛更容易控制我。","所以对莫布来说，控制我比控制托克或特普洛容易得多。"],[9,"wants to try to take over","想再次试图接管魔法界","想再试一次，夺取魔法界的控制权"],[11,"Where is the relic","我们必须在他之前到达","我们必须抢在他前面拿到它"],[15,"a strong vision of his parents","几乎被一股强烈的对父母的幻像推倒在地","眼前突然浮现出父母的身影，那景象强烈得让他几乎站不稳"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 91 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep90){
  for(const [i,en,oldText,newText] of [[4,"message stone","他把消息石扔了出去","他把信息石扔了出去"],[5,"in Magica","你们为什么不去魔法学校","你们怎么不在魔法界"],[8,"Zann ignored them","赞无视他们","赞没接他们的话"],[9,"almost felt sorry","他差已点觉得莫布很可怜","他差一点有些同情莫布"],[10,"Zann blurted out","赞怒突然说","赞脱口而出"],[11,"reached into her pocket","佩达从口袋里伸手","佩达把手伸进口袋"],[12,"he could hear voices","他可以听到声音","他还能听见有人说话"],[13,"go for a little swim","准备去游会泳吧","准备下去游两下吧"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 90 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep89){
  for(const [i,en,oldText,newText] of [[0,"cooed at Zing","一个年轻的女孩对辛","一个年纪较小的女孩对齐恩"],[0,"bounded along","辛高兴地","齐恩高兴地"],[1,"Halt!","停吓！","停下！"],[3,"Zing flew along","辛起飞了起来","齐恩也飞了上来"],[4,"elaborate house","一栋建在树梢上又大又复杂房屋上","树梢上一栋宽敞精巧的房子前"],[5,"green hair and skin","她有着绿色的头发和像女孩一样的皮肤","她和女孩们一样，头发和皮肤都是绿色的"],[6,"One thing they should do","他们应该做的一件事就是学会不要让人动不了","她们首先该学的是别随便定住别人"],[11,"searching in vain","在无尽的寻找中度过余生","找上一辈子也找不到"],[13,"Come on, Zing","快点，辛！","快来，齐恩！"],[14,"Zing seemed reluctant","辛似乎","齐恩似乎"],[15,"touched his message stone","他的消息石","他的信息石"],[15,"the message stone suddenly","消息石突然","信息石突然"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 89 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep88){
  for(const [i,en,oldText,newText] of [[3,"Zing let out","辛发出","齐恩发出"],[4,"held out the mibbit","维伸出手让米比特。","维把米比特递到达布面前。"],[5,"get wet again","我想是时候再湿一次了","看来又得下水了"],[7,"spotted a flash of blue","他然后看到","接着他看到"],[8,"We're not alone","我们不是一个人","这里还有别人"],[9,"noticed Zing","注意到了辛","注意到了齐恩"],[9,"Zing chirped","辛高兴地","齐恩高兴地"],[10,"warm up to strangers","辛通常","齐恩通常"],[10,"You mean Zing","你是指辛吗","你是指齐恩吗"],[10,"Hearing his name","辛发出了另一个鸣叫","齐恩又叫了一声"],[12,"All the girls giggled","盯着她。","盯着赞。"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 88 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep87){
  for(const [i,en,oldText,newText] of [[1,"shaded his eyes","达布遮住眼睛","达布抬手挡住阳光"],[1,"My name is Vee","我叫维。\"我是","我叫维。我是"],[3,"Vee gasped","维伊惊呼","维倒吸了一口气"],[5,"overwhelms anyone","压倒周围的任何人","让附近的人失去反应能力"],[5,"take over Magica","再次夺取魔法","再次夺取魔法界的控制权"],[6,"isn't interested in Magica","莫布对魔法不再感兴趣了","莫布对魔法界不再感兴趣了"],[9,"immobilize a mibbit","要让一个米比特不感到恐慌","要让米比特动弹不得，又不惊动它，"],[13,"inscribe message moths","刻写消息飞蛾","给传信蛾刻字"],[13,"his message stone","他的消息石","他的信息石"],[15,"They're in a forest","韦说","维说"],[15,"World X","\"X 世界！我就知道——我的父母一定在 X 世界！\"","\"世界X！我就知道——我的父母一定在世界X！\""]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 87 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep86){
  for(const [i,en,oldText,newText] of [[2,"in Chronos","在他们一路走回虫洞的过程中","在克罗诺斯走回虫洞的路上"],[3,"waking dream","另外，我敢打赌那是我们在维萨的世界的时候！记得吗？","还有，我敢打赌，我醒着做梦那次，我们经过的就是维萨的世界！记得吗？"],[6,"Sure. I mean, some of them.","当然。我的意思是说，我读过一些书。","当然。呃，我是说，有几本读过。"],[8,"help you navigate","帮助你导航","帮你找到方向"],[11,"he couldn't help hoping","尽管如此，他还是忍不住希望。","尽管如此，他心里还是升起了一丝希望。"],[12,"Drat","啪！","扑通！"],[13,"nibbling at the swaying water grasses","啄食摇曳的水草","轻咬着摇曳的水草"],[14,"He touched his hair to dry it","他摸了摸自己的头发以让它变干。","他摸了摸头发，把它变干了。"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 86 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep85){
  for(const [i,en,oldText,newText] of [[1,"Several moments passed","几分钟过去了","过了一会儿"],[2,"stepped toward the wormhole and waited","停下了脚步","停下来等"],[4,"the natives reached","土著们到了他们那里","当地人走到了他们跟前"],[8,"catch Wyssa","抓捕维萨","追上维萨"],[11,"tasteless but filling","但却很饱","却很顶饱"],[12,"Like everything else in Chronos","就像在克罗诺斯里一样，一切都在缓慢移动。","和克罗诺斯的一切一样，梦里的时间也过得很慢。"],[13,"blinking in the pale gray light","眨着苍白的灰色光线","在灰白的微光中眨了眨眼"],[14,"It seemed to take forever","似乎似乎","似乎"],[15,"jagged lightning splitting","天空中闪电苍白而锯齿状","一道道锯齿般的闪电划破天空"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 85 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep84){
  for(const [i,en,oldText,newText] of [[4,"Join friction","加入摩擦。","一起搓手施法。"],[4,"rubbed their hands together","互相搓动着双手","各自搓起双手"],[6,"That Seeking spell","查找咒语","寻找咒语"],[7,"let out a loud honking","发出一声响亮的\"呱呱\"怪叫","大声模仿了一声鹅叫"],[8,"Zing flying","赞带着女孩们飞速跑出，辛在头顶上飞翔","赞拔腿就跑，女孩们紧随其后，齐恩在头顶飞翔"],[11,"fake snuffer goose","龙车上的熄焰鹅","龙车上那只假的熄焰鹅"],[11,"staying with Teplo","我在和特普洛在一起时候学会了它语言中的一些词。","我们和特普洛待在一起时，我学会了几句鹅语。"],[13,"grabbed at the next wormhole","赞抓住下一个虫洞并跌跌撞撞地进了去。","赞伸手探向下一个虫洞，一头跌了进去。"],[14,"leaving almost no color anywhere","虫洞旋转着关闭并消失，几乎没留下任何颜色。","虫洞旋转着合拢，消失了，四周几乎看不到什么色彩。"],[15,"Zing!","辛！","齐恩！"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 84 translation correction anchor changed: '+i);
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,9),{id:result[9].id,text:result[9].text+' '+result[10].text,translation:result[9].translation+' '+result[10].translation},...result.slice(11)];
 }
 if(ep83){
  for(const [i,en,oldText,newText] of [[1,"Darb and Zing","达布和辛","达布和齐恩"],[2,"Zann grabbed Zing","赞抓住辛","赞抓住齐恩"],[4,"lava near","朝德拉克人喷出一小团岩浆","喷出一小团岩浆，落在德拉克人附近"],[6,"eyed Zing","打量着辛","打量着齐恩"],[6,"Zing? Training","辛？训练","齐恩？训练"],[11,"I've never heard","没有。他们从没提到过这样一个地方。","我想没有。我从没听说过这样的地方。"],[12,"You'd better","你最好回到虫洞","你们最好回到虫洞"],[12,"Let's zap back","我们回到沸腾的湖那里去","我们瞬间转移回沸腾的湖边吧"],[14,"we couldn't","哦，我们可不想","哦，我们不能离开"],[15,"scorched landscape","焦灼的景观","焦黑的荒地"],[16,"walked without talking","他们呢默默地","他们默默地"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 83 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep82){
  for(const [i,en,oldText,newText] of [[5,"Zing chirped","嗡嗡鸣叫，听起来有些紧张","齐恩叫了一声，听起来有些紧张"],[9,"Really? You came here","来到德拉克的？","来到德拉克的？\""],[10,"Zann turned","赞转过身。赞转过头去。","赞转过身。"],[12,"a warning blast of flame","他发出一声警告的火焰","它喷出一团火焰示警"],[14,"batted him out of the air","其他一只龙跳起来，袭击了他","另一条龙跳起来，把它从空中拍了下去"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 82 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  for(const row of result) if(row.text.includes('Zing')) row.translation=row.translation.replaceAll('辛','齐恩');
  return result;
 }
 if(ep81){
  for(const [i,en,oldText,newText] of [[4,"message stone","消息石","信息石"],[5,"I assumed","我本假设","我原以为"],[9,"Truth spell","还有，她在未经赞同意的情况下对他使用了真言咒语，哦！","还有，她没征得赞的同意就对他用了真言咒。哦！"],[12,"message stone","消息石","信息石"],[12,"Join friction","大家一起加入摩擦","大家一起搓手施法"],[13,"a harness for Zing","为辛召唤了一个缰具","给齐恩变出了一副挽具"],[15,"landed in a pool","啪！","扑通！"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 81 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,7),{id:result[7].id,text:result[7].text+' '+result[8].text,translation:result[7].translation+' '+result[8].translation},...result.slice(9)];
 }
 if(ep80){
  for(const [i,en,oldText,newText] of [[6,"narrowed her eyes","瞥了赞一眼，眼神愈发冷峭","眯起眼睛盯着赞"],[7,"Morb was tricking you","你甚至不知道当莫布在欺骗你时发生了什么","莫布在骗你，你竟然一点也没察觉"],[9,"Zing cowered","辛在达布身后缩着","齐恩缩在达布身后"],[9,"The shackles exploded","手铐爆炸了","镣铐炸开了"],[10,"Gliss stammered","格莉丝口吃着","格莉丝结结巴巴地说"],[12,"they all stayed quiet","她们都安静了片刻","大家都沉默了片刻"],[15,"Zing let out","辛发出了","齐恩发出了"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 80 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep79){
  for(const [i,en,oldText,newText] of [[0,"some tricks","我会一些技术","我有几个办法"],[4,"aren't real","龙并不是真的","龙是不存在的"],[6,"Perda hissed","佩达嘶嘶地说","佩达压低声音说"],[11,"Then you'd better sleep","你们最好先睡一会儿","然后你们最好睡一会儿"],[12,"stifled a yawn","屏住了哈欠","忍住了一个哈欠"],[15,"felt his heart sink","感到心沉了下去","心里一沉"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 79 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  for(const row of result) if(row.translation.includes('辛')&&row.text.includes('Zing')) row.translation=row.translation.replaceAll('辛','齐恩');
  return result;
 }
 if(ep78){
  for(const [i,en,oldText,newText] of [[5,"What's the problem","怎么了，贤？","怎么回事，贤？"],[6,"trying to flame you","它想火烧你","它是想朝你喷火"],[8,"knobby head","抓着龙的隆凸的头","挠着小龙凹凸不平的脑袋"],[9,"With a whistle","他吹了一声口哨，飞下了街道","它啸了一声，沿着街道飞了出去"],[15,"No, I'm afraid not","没有，我恐怕不行","恐怕没有"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 78 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  for(const row of result) if(row.translation.includes('辛')&&row.text.includes('Zing')) row.translation=row.translation.replaceAll('辛','齐恩');
  return result;
 }
 if(ep77){
  for(const [i,en,oldText,newText] of [[5,"Perda wondered","时想。","时问。"],[11,"Zing is much smaller","辛小得多","齐恩小得多"],[12,"described Zing","或辛","或齐恩"],[12,"described Zing","描述辛","描述齐恩"],[12,"I'm late for work","我要迟到了","我上班要迟到了"],[13,"His name is Zing","名字叫辛","名字叫齐恩"],[14,"Zing!","\"哇！\"","\"齐恩！\""]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 77 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,5),{id:result[5].id,text:result[5].text+' '+result[6].text,translation:result[5].translation+' '+result[6].translation},...result.slice(7)];
 }
 if(ep76){
  for(const [i,en,oldText,newText] of [[0,"Darb and Gliss came here","我希望达布和格莉丝来这里","希望达布和格莉丝也到了这里"],[2,"Let's go, you two","你们两！","你们俩！"],[3,"effortless navigation","毫不费力的导航","轻松穿行的样子"],[5,"Perda asked","佩尔达问","佩达问"],[13,"your home world","你的家园","你们的世界"],[15,"sloppy Healing spells","你总是做得不好治疗咒语","你的治疗咒老是施得不怎么样"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 76 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const join=(a,b)=>({id:result[a].id,text:result[a].text+' '+result[b].text,translation:result[a].translation+' '+result[b].translation});
  return [...result.slice(0,6),join(6,7),join(8,9),...result.slice(10,14),join(14,15)];
 }
 if(ep75){
  for(const [i,en,oldText,newText] of [[0,"muffled voice","声音很沉闷","隔着布，听起来闷闷的"],[5,"dark and stormy","它乌云密布，雷电在里面每隔几秒闪烁一下","那是一朵阴沉的雷云，每隔几秒就闪过一道闪电"],[5,"pale and peaceful sky","在其他浅色平静的天空中，它绝对显得特别","在其余淡色而宁静的天空中，它格外显眼"],[7,"painful stings","曾受到被弗利兹刺痛的痛苦","被弗利兹蜇得很疼"],[8,"the flizzes gather","小闪光","弗利兹"],[9,"succumbing even faster","他们的情况比我想得还要糟","他们撑不住了，比我担心的还快"],[14,"If the flizzes don't return soon","飞蛾们再不回来","弗利兹再不回来"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 75 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep74){
  for(const [i,en,oldText,newText] of [[0,"rub his other hand against his side","用另一只手擦拭自己的侧面","用另一只手摩擦身侧"],[2,"the steady hum","稳定的魔法能量的嗡嗡声","魔法能量持续发出的嗡鸣"],[2,"A cup of airberry juice","一个空气浆果汁的杯子","一杯空气浆果汁"],[7,"small cottage","一个小山舍的门口","一间小屋的门"],[10,"Darb, Gliss, and Zing","达布、格莉丝和辛","达布、格莉丝和齐恩"],[10,"Oh, dear","哦，亲爱的","哎呀"],[10,"they've been spotted","看看他们是否有被发现","问问有没有人见过他们"],[14,"Splash!","\"嗖！\"扑通！\"","\"嗖！\"扑通！ \""]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 74 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep73){
  for(const [i,en,oldText,newText] of [[0,"vision faded away","视线渐渐模糊","眼前的幻象消失了"],[2,"gave one last yank","最后拉了拉赞的耳朵，他瞬间失去了抓握","最后使劲拽了一下赞的耳朵，他只好松了手"],[6,"Nothing else happened","当一缕烟雾从他手中飘起时，什么也没有发生时，他皱起了眉头","一缕烟从他手中飘起，他皱了皱眉。除此之外什么也没发生"],[6,"around my head","在我头上创造一个护盾咒语","施个护盾咒，把我的头罩住"],[10,"Gliss, Darb, and Zing","格莉丝、达布和辛","格莉丝、达布和齐恩"],[11,"held up her hands","举起了她的手，手上现在覆盖着奇怪的紫色符号","举起双手，上面布满了奇怪的紫色符号"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 73 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep72){
  for(const [i,en,oldText,newText] of [[5,"Zing, my pet dragon","宠物龙辛","宠物龙齐恩"],[7,"There are whole worlds","外面有许多你从未听说过的东西","外头有许多你从没听说过的世界"],[8,"created for Zing","为辛创造","为齐恩制作"],[10,"track Zing","追踪辛","追踪齐恩"],[14,"Darb, Gliss, and Zing","达布、格莉丝和辛","达布、格莉丝和齐恩"],[15,"my—","一个能包含我所需材料的世界","一个有我需要的材料的世界"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 72 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep71){
  for(const [i,en,oldText,newText] of [[0,"Life Force Locator","迅速进行了一个生命能量定位咒语","迅速施了个探测生命的咒语"],[2,"make it past those two monsters","成功穿过那两个怪物","成功绕过那两个怪物"],[13,"the scatter beast","散裂兽","散射兽"],[14,"numb lips","赞嘴唇麻木地嘟囔着","赞的嘴唇还在发麻，只能含糊地嘟囔一声"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 71 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,2),{id:result[2].id,text:result[2].text+' '+result[3].text,translation:result[2].translation+' '+result[3].translation},...result.slice(4)];
 }
 if(ep70){
  for(const [i,en,oldText,newText] of [[0,"I couldn't hold on","我无法坚持住！","我没能抓住她！"],[1,"his hand came up empty","但他的手空了","却抓了个空"],[2,"through the Skellia wormhole","他从斯基利亚虫洞中发现了它，并真的朝它跳去","他透过通往斯凯利亚的虫洞看到了那条鱼，就猛扑了过去"],[2,"Hang on. I'm going to try harder","等一下。我会更努力尝试下一个","抓紧了。下一个虫洞我会再用力些"],[5,"ignored the magical burn","他无视了魔法般的灼热，向前拉自己","他忍着魔力带来的灼痛，奋力把自己往前拉"],[8,"as the opening grew bigger","他们向后跳去，随着开口的扩大，发出一阵能量爆发，烧焦了几棵附近的树木，变成了焦树桩","他们向后一跳。裂口越张越大，爆出一股能量，把附近几棵树烧得只剩下焦黑的树桩"],[13,"heard Perda cry out","听到佩尔达的喊叫声","听到佩达痛叫了一声"],[15,"the deca-stinger appeared","十刺虫出现","十刺兽出现"],[15,"while they're both distracted","趁他们都分心的时候","趁它们顾不上我们"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 70 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,4),{id:result[4].id,text:result[4].text+' '+result[5].text,translation:result[4].translation+' '+result[5].translation},...result.slice(6)];
 }
 if(ep69){
  for(const [i,en,oldText,newText] of [[2,"Let's join friction","让我们一起摩擦吧","我们合力施法吧"],[3,"held out his other hand","伸出了另一个手","伸出了另一只手"],[7,"sounded nervous","达布声线紧张","达布的声音有些紧张"],[8,"More are coming","更多来了","更多吞食鱼过来了"],[9,"I'm looking","我在看","我正在找"],[11,"wrinkling her nose","皱着鼻子闻到的气味","被这股气味熏得皱起了鼻子"],[13,"free hand","赞用他的自由的一只手在水中踢动双脚，推动自己前进","赞双脚蹬水，用空着的那只手向前划"],[14,"restored the shackles","迅速恢复了在魔法界时束缚他们手臂的枷锁","赶紧重新施展镣铐咒，把他们的手臂像在魔法界时那样扣在一起"],[15,"lose her grip","格莉丝握着佩达的手松了","格莉丝没能抓住佩达的手"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 69 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep68){
  for(const [i,en,oldText,newText] of [[1,"They're clustering","他们聚集在海岸上！这很奇怪——他们通常不这样做。","它们都聚到岸边来了！真奇怪，平时可不这样。"],[5,"They definitely noticed","他们肯定注意到了","它们肯定察觉到了"],[6,"we cannot welcome","恐怕我们无法欢迎你们进入我们的村庄","恐怕我们不能让你们留在村里了"],[8,"Wait here","等一下。","你们在这儿等着。"],[9,"Shh","嘘/","嘘。"],[11,"out of reach of the gulpers","还在吞食鱼的可及范围之外","吞食鱼还够不着"],[11,"today's catch","清理和烹饪今天的收获","收拾并煮好今天捕到的鱼"],[13,"They must have sensed","他们一定感应到了","它们一定感应到了"],[13,"they might swallow","否则他们可能会把我们","否则它们可能会把我们"],[15,"cut off from the shore","将与岸隔绝","就回不了岸了"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 68 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep67){
  for(const [i,en,oldText,newText] of [[0,"a small sizzle","他仅仅只能发出一小股能量的滋滋声","他只勉强放出一小股滋滋作响的能量"],[0,"swim away","让佩达得以远离它","让佩达趁机游开"],[1,"fiery breath","用他的火焰呼吸来击败它们","朝它们喷火"],[1,"whistling his hypnotic tune","发出他的催眠旋律","吹起催眠的曲调"],[4,"your strange bird","你们奇怪鸟儿","你们那只奇怪的鸟"],[6,"Ello!","\"你好！\"有人喊道","\"埃洛！\"有人喊道"],[7,"wooden huts on stilts","一小群简陋的木屋","几间用木桩撑起的简陋木屋"],[9,"the most dangerous beasts","你怎么会不知道他们？他们是","你怎么会不知道它们？它们是"],[12,"were after you","会追逐你的原因","为什么会追着你们不放"],[15,"swallow them whole","它们把它们整吞下去","它们会把虫洞整个吞下去"],[15,"as they all realized","赞盯着他的朋友们，随着他们意识到这意味着什么。","赞望着朋友们，大家这才意识到这意味着什么。"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 67 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep66){
  for(const [i,en,oldText,newText] of [[0,"plummeting through","在阴暗的色彩和形状万花筒中跌落","在昏暗中急速下坠，四周的色彩和形状像万花筒一样变幻"],[2,"were counting on him","都靠着他","都指望着他"],[3,"hot breath on his neck","听到辛热烈的呼吸在他的脖子上","也感觉到辛热乎乎的气息喷在他脖子上"],[6,"hind claws in Zann's backpack","后爪还在赞的背包里","后爪仍牢牢勾住赞的背包"],[8,"fight the angry water","与愤怒的水搏斗","抵挡汹涌的海浪"],[9,"Wind-driven rain","带着风的雨","迎面打来的风雨"],[13,"She linked hands","她和赞以及格莉丝握了手。","她拉起赞和格莉丝的手。"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 66 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep65){
  for(const [i,en,oldText,newText] of [[0,"leave on bad terms","以不好的方式离开","和朋友们闹得不愉快就离开"],[1,"extra credit work","食品和饮料创作课做赚一些额外的学分","食品和饮料制作课做个额外加分的作业"],[3,"without Zing there","没有辛在那里试图吃它们，制作泡莓舒芙蕾会更简单","只要辛不在旁边偷吃，做泡莓舒芙蕾就容易多了"],[4,"snapped his fingers","用手指打了个响亮的响指","打了个响指"],[7,"navigating the vortex","来在漩涡中导航","用来穿越漩涡"],[8,"Its ragged mouth","它破碎的嘴巴张得更大","虫洞参差不齐的开口越张越大"],[11,"Then why did you","那你为什么要？","那你为什么还要骗我？"],[14,"familiar whistle","熟悉的口哨声。嗖！","熟悉的哨声。是辛！"],[14,"blast of irritated flame","喷出一股恼人的火焰","气呼呼地喷出一股火焰"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 65 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep64){
  for(const [i,en,oldText,newText] of [[2,"Zann's head spun","赞的脑袋旋转着","赞一时有些晕头转向"],[3,"only if you'll let me","不过只有你愿意让我和你一起去的情况下。","不过你得答应让我跟你一起去。"],[4,"That's my deal","这是我的交易。要么接受，要么拒绝。","条件就是这样，答不答应随你。"],[10,"than the ones in First City","第一城市的虫洞","第一城的虫洞"],[11,"jumped back","赞后退一步，随着虫洞发出一小阵魔法能量","虫洞突然迸出一股魔法能量，赞赶紧向后一跳"],[13,"as usual lately","像往常一样心不在焉","像最近这段时间一样心不在焉"],[14,"Boz smiled at him","博兹对他说笑了笑","博兹朝他笑了笑"],[14,"slumped with relief","赞轻松地瘫倒下来","赞一下子松了口气"],[15,"zapped out of the house","瞬间消失在房子里","转眼就离开了屋子"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 64 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,6),{id:result[6].id,text:result[6].text+' '+result[7].text,translation:result[6].translation+' '+result[7].translation},...result.slice(8)];
 }
 if(ep63){
  for(const [i,en,oldText,newText] of [[5,"knocked off course","被那只奇怪的异世界动物打乱了方向","被那只奇怪的异世界动物弄偏了路线"],[5,"For all we know","就我们所知，他们现在可能在X世界","说不定他们现在就在世界X"],[6,"asking around about it","问了这件事","四处打听世界X"],[6,"What was it like?","你和维萨的旅行是什么样的。","你和维萨的那趟旅行到底怎么样？"],[7,"looked impressed","佩达看起来很印象深刻","佩达一脸惊叹"],[8,"Gliss gasped","格莉丝很惊讶，眼泪涌上了她的眼睛。","格莉丝倒吸了一口气，眼里涌出了泪水。"],[11,"Zapping to any","跳到任何一个虫洞","传送到任何一个虫洞"],[14,"another part of the swamp","沼泽的另一部分","沼泽的另一处"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 63 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,8),{id:result[8].id,text:result[8].text+' '+result[9].text,translation:result[8].translation+' '+result[9].translation},...result.slice(10)];
 }
 if(ep62){
  for(const [i,en,oldText,newText] of [[4,"The hole that Zing had once blasted","辛曾经在赞的窗户上炸开的洞","辛曾经在赞的窗户上炸出的洞"],[8,"Those were just dreams","不过那只是梦想。","不过那些只是梦。"],[9,"shooting a small flame","一小火焰","一小团火焰"],[11,"nod","带有光莓酱的米饭","拌着光莓酱的米饭"]]){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 62 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,3),{id:result[3].id,text:result[3].text+' '+result[4].text,translation:result[3].translation+' '+result[4].translation},...result.slice(5)];
 }
 if(ep61){
  const fixes=[
   [0,"Zann's mind whirled",'赞的脑海旋转着','赞脑子里思绪翻涌'],
   [0,"the airship door opening",'飞船们轻轻开启','飞船舱门轻轻开启'],
   [0,"with her back to him","维娜正背对着他站在里面，","维娜正背对着他站在里面。"],
   [4,"behind Boz, Teplo",'身后是博兹、特普洛和其他几个人','跟在博兹、特普洛和其他几个人身后'],
   [6,"dripping with stalactites",'里面滴落着钟乳石','里面的钟乳石滴着水'],
   [7,"You can't douse me!",'你不能熄灭我！','你不能封住我的魔法！'],
   [7,"after you've listened to us",'在你听我们说完之前，我们会解除法术','等你听我们说完，我们就解除咒语'],
   [9,"If you feel that strongly",'如果你这么强烈地觉得','如果你这么坚持'],
   [11,"in Teplo's hand",'闪烁并颤抖 "趴下！"','闪烁并颤抖。 "趴下！"'],
   [13,"we just destabilized the Cave",'我想我们刚刚让洞穴失去了稳定','我想我们刚才让洞穴变得不稳定了'],
   [14,"shot over them",'朝他们飞来的能量箭','从他们头顶掠过的能量'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 61 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,12),{id:result[12].id,text:result[12].text+' '+result[13].text,translation:result[12].translation+' '+result[13].translation},result[14]];
 }
 if(ep60){
  const fixes=[
   [2,"had barely made it out of range",'几乎在封印咒语封锁那一段洞穴之前逃了出来','在封印咒语封住那段洞穴前，才险险逃出咒语的范围'],
   [2,"She got outvoted",'她被大多数的票压倒了。','投票时，多数人没站在她那边。'],
   [5,"sighed with frustration",'沮丧德叹了口气','沮丧地叹了口气'],
   [6,"scrubby trees",'灌木树','灌木丛'],
   [6,"perched on the highest branches",'也栖息在树顶的最高枝干上在睡觉','也在树顶最高的枝头睡着'],
   [8,"the furies will go crazy",'狂龙会变得疯狂','狂龙会发狂的'],
   [10,"what I signed up for",'这比我预想的要危险得多！','这比我当初答应做的事危险多了！'],
   [11,"lose your nerve",'我从没想到你会失去勇气。','我没想到你会打退堂鼓。'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 60 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,12),{id:result[12].id,text:result[12].text+' '+result[13].text,translation:result[12].translation+' '+result[13].translation},result[14]];
 }
 if(ep59){
  const fixes=[
   [1,"Or had he?",'还是没有吗？','可他真的没被发现吗？'],
   [1,"barely louder than a heartbeat",'几乎比心跳声还小','只比心跳声大那么一点'],
   [2,"staring at Zann's crawler hungrily",'饥渴地盯着','馋得直盯着'],
   [3,"the crawler perched on its shoulder",'停在肩上的爬行器','趴在那人肩上的爬行者'],
   [5,"I didn't notice you were gone for a few minutes",'我没有注意到你离开了几分钟。','过了几分钟，我才发现你离开了。'],
   [7,"the Cave and all the powerful magic in the relics",'封闭洞穴和遗物中的强大的魔法是不对的','封闭洞穴、把遗物里的强大魔法也一并封存是不对的'],
   [9,"But another part of him",'但他内心的另一部分很高兴能有她的帮助。','不过，有她帮忙，他心里其实也很高兴。'],
   [11,"we'll pay your fee",'我们会支付你的费用。','我们会付给你报酬。'],
   [11,"so overwhelmed",'兴奋得几乎无法动弹','激动得几乎动不了'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 59 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep58){
  const fixes=[
   [1,"facing the same direction",'朝面着','朝着'],
   [2,"It's a hologram",'一幅全息图','一个全息影像'],
   [5,"dozens of identical stones",'几个散落在洞室地板上的相同的石头','几十块散落在洞室地面上一模一样的石头'],
   [6,"held a message from his parents",'藏着。他父母的消息','藏着他父母的消息'],
   [8,"he said briskly",'他简洁明了地说','他干脆地说'],
   [13,"from the same cavern",'来自同一个洞穴的','同一个洞室里的'],
   [14,"didn't notice his and Zing's departure",'虽然赞的朋友们在看着大人，没有注意到他和辛的离开。','赞的朋友们正看着大人，没注意到他和辛离开。'],
   [14,"his only chance to play the message",'他唯一的在石头上播放信息的机会','他播放石头里那条留言的唯一机会'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 58 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const ends=[2,3,4,5,7,8,9,10,11,12,13,14,15];let start=0;
  return ends.map(end=>{const g=result.slice(start,end);start=end;return {id:'panel'+end,text:g.map(r=>r.text).join(' '),translation:g.map(r=>r.translation).join(' ')};});
 }
 if(ep57){
  const fixes=[
   [0,"This is outrageous!",'太糟糕了！','太不像话了！'],
   [1,"get distracted and crash",'她们会分心并出事','它们一分心，飞船就会坠毁'],
   [2,"message moth",'消息飞蛾','传信蛾'],
   [2,"minor sort of magic",'小型魔法','小魔法'],
   [6,"You'll each get one",'你们每人会得到一只.','你们每人领一只。'],
   [7,"Once your crawler bonds to you",'你的爬行者与您建立联系后','爬行者一旦认定了你'],
   [8,"dug its claws into",'把爪子钉在','用爪子紧紧抓住'],
   [11,"Not just any relic",'不只是任何遗物。','这可不是普通的遗物。'],
   [12,"her fingers to do a Healing spell",'她用手指摩擦施展治疗咒语。','她搓了搓手指，要施展治疗咒。'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 57 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [{id:result[0].id,text:result[0].text+' '+result[1].text,translation:result[0].translation+' '+result[1].translation},...result.slice(2)];
 }
 if(ep56){
  const fixes=[
   [1,"snapping irritably at his heels",'他的鹅在他身后不耐烦地啄着','他的鹅跟在后面，不耐烦地啄他的脚后跟'],
   [2,"airship that will transport us",'将我们运输到洞穴的飞船','载我们去洞穴的飞船'],
   [3,"destabilizing surges",'不断发出扰动','不断释放扰乱魔法的能量波动'],
   [4,"This vehicle",'这辆交通工具','这艘飞船'],
   [5,"Are those dragons?",'那些是龙吗？赞问。我从未见过这样的！','"那些是龙吗？"赞问。"我从未见过这样的龙！"'],
   [8,"flaming breath",'用它们的火焰呼息进攻','朝它喷火'],
   [11,"peering out the window",'在窗外窥视','望着窗外'],
   [11,"sit here with us",'跟我们这些无聊的老人在坐在一起','跟我们这些无聊的老家伙坐在一起'],
   [13,"But Zing wasn't heading",'但星辛并没有朝玻璃箱去','但辛并没有朝玻璃箱跑去'],
   [14,"expedition leaders",'探险队的队长们','探险队的领队们'],
   [14,"wouldn't mind if Zing had a snack",'托克不会介意如果辛吃点零食','托克不会介意辛吃点零食'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 56 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return [...result.slice(0,10),{id:result[10].id,text:result[10].text+' '+result[11].text,translation:result[10].translation+' '+result[11].translation},...result.slice(12)];
 }
 if(ep55){
  const fixes=[
   [0,"face was livid",'老人的脸色苍白。','老人气得脸色铁青。'],
   [1,"Thank goodness!",'太感谢了！','谢天谢地！'],
   [1,"blasting him with angry flames",'赞躲开了正在朝他飞来的辛，辛用愤怒的火焰朝他喷射。','辛气冲冲地飞过来，朝赞喷火。赞连忙低头躲开。'],
   [4,"Whatever you say",'无论你说什么。','随你怎么说。'],
   [8,"after Morb's recent adventures",'但在莫布最近的冒险之后','但在莫布最近闹出那些事之后'],
   [13,"let Zann come along",'让赞跟一起去','让赞跟我们一起去'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 55 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const enHead=`Glancing around, he saw Perda, Darb, and Teplo staring at him. "What's going on?"`;
  const zhHead='赞环顾四周，看到了佩达、达布和特普洛盯着他。"发生了什么事？"';
  assert(result[2].text.startsWith(enHead+' ')&&result[2].translation.startsWith(zhHead+' '),'Episode 55 subtitle boundary changed');
  const joined={id:result[0].id,text:result[0].text+' '+result[1].text+' '+enHead,translation:result[0].translation+' '+result[1].translation+' '+zhHead};
  const remainder={...result[2],text:result[2].text.slice(enHead.length+1),translation:result[2].translation.slice(zhHead.length+1)};
  return [joined,remainder,...result.slice(3)];
 }
 if(ep54){
  const fixes=[
   [0,'Rubbing his fingers','赞用手指揉了揉，摸到了','赞搓了搓手指，摸了摸'],
   [1,'The note explained','笔记解释了','纸条上写明了'],
   [4,'a balcony jutting from the second floor','二楼的阳台','二楼伸出的阳台'],
   [5,'a linen closet','布料储藏室','布草间'],
   [7,'He zapped again','他又一次发出"嗖"的声音','他又施法瞬移了一次'],
   [8,'He thought fast.','他迅速思考。','他赶紧想了个借口。'],
   [11,'Did the Red Council close up','红魔法师封闭了虫洞','红魔法师委员会封住了虫洞'],
   [14,'Zann stared','赞姆盯着','赞盯着'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 54 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep53){
  const fixes=[
   [3,'juggling it from one hand to the other','一只手把石头从一只手上抛到另一只手，试图不让它烫到他的皮肤','把石头在两手间来回抛，免得烫伤自己'],
   [6,'Down, girl','下去，小女孩。','乖，别扑。'],
   [6,"It's just us.",'这里只有我们。','是我们回来了。'],
   [12,"that doesn't leave much time",'……这不留太多时间。','……这样就没剩多少时间了。'],
   [14,'zapped himself into his pajamas','赞穿上了他的睡衣','赞用魔法换上睡衣'],
   [14,'rubbed his fingers','赞用手指擦了擦','赞搓了搓手指'],
   [14,'lying to his best friend','他对对他的好朋友撒谎感到内疚。','他为自己对最好的朋友撒谎感到内疚。'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 53 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const ends=[1,2,3,4,5,6,7,8,10,12,13,14,15];let start=0;
  return ends.map(end=>{const g=result.slice(start,end);start=end;return {id:'panel'+end,text:g.map(r=>r.text).join(' '),translation:g.map(r=>r.translation).join(' ')};});
 }
 if(ep52){
  const fixes=[
   [0,'he zapped back into the lab','他又回到实验室','他又瞬移回实验室'],
   [0,'Letting Reds rule is inside out!','让红魔法师统治是颠倒的！','让红魔法师当家，简直是本末倒置！'],
   [4,'said Zann, placing his hands on his pants','"干了。"赞说着把双手放在裤子上。','赞把手按在裤子上，念道："变干！"'],
   [4,'small lump in his pocket','小块状物','小硬块'],
   [5,'a different magical world','另一个魔法界','另一个魔法世界'],
   [7,'providing the magic to make repairs','格莉丝正在帮助他提供修复所需的魔法。','格莉丝在施法帮他修理围栏。'],
   [10,'gave Zann a funny look','格莉丝投以赞一个奇怪的眼神','格莉丝奇怪地看了赞一眼'],
   [13,'pass it on to Boz','把它转达给博兹','把它交给博兹'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 52 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep51){
  const fixes=[
   [4,'An older woman','一位老人','一位年长的女士'],
   [4,'We have to get going.','"抱歉，我们得走了。"他说。"','"抱歉，"他说，"我们得走了。"'],
   [6,'back to our regular lives','回到我们在无聊的沼泽底生活了','回到无聊的沼泽底，过原来的日子了'],
   [12,'looking around with wide eyes','她睁大眼睛的四处张望。','她睁大眼睛四处张望。'],
   [14,"Magica hasn't seen the last of me!",'魔法界还没有见到我的最后一面！','我还会回魔法界的！'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 51 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep50){
  const fixes=[
   [0,'pieces of the broken jawbone','向破碎下颌骨的碎片冲去','扑向地上的下颌骨碎片'],
   [2,'get through that shield','穿透那道盾牌','穿过那道护盾'],
   [2,'no intention of getting through the shield','穿过盾牌','穿过护盾'],
   [5,"Magica hasn't seen the last of me!",'魔法界还没有见到我的最后一面！','我还会回魔法界的！'],
   [7,'waiting in a small room','一个小房间里等待，他们即将','一个小房间里等候。他们即将'],
   [11,"couldn't blame Jev",'感到意外，毕竟他自己','感到意外。毕竟他自己'],
   [7,'overstuffed chair','绒面扶手椅','厚软的扶手椅'],
   [7,'a jaunty ribbon','一条俏皮的丝带','一条亮眼的丝带'],
   [12,'up a long aisle','走上一条长长的走廊','沿着长长的过道往前走'],
   [12,'popped and sparkled overhead','五彩缤纷的能量在空中闪烁和爆炸。','一团团彩色能量在头顶迸开，闪闪发亮。'],
   [14,'trapped between worlds','他的父母还活在某个困于两个世界的地方吗？','他的父母还活着吗？他们是不是被困在两个世界之间？'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 50 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep49){
  const fixes=[
   [2,'still frozen in place','仍然呆在那里','仍被定在原地'],
   [2,"deflected Zann's Blast spell",'爆裂咒语','爆炸咒语'],
   [3,'by removing that skull','我通过移除头骨停止了另一台机器。','我拿走那个骷髅头，另一台机器就停了。'],
   [8,'he blasted the tank','让机器上的罐子爆炸了','炸碎了机器上的水箱'],
   [9,'I already know about the accident','我已经知道了。','那场意外我已经知道了。'],
   [11,'Mouth of the Undead','亡灵之口之口','亡灵之口'],
   [12,"he was getting to the boy",'他触动了这个男孩','他的话让赞动摇了'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 49 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const paired=result.slice(13,15);
  return [...result.slice(0,13),{id:'panel15',text:paired.map(x=>x.text).join(' '),translation:paired.map(x=>x.translation).join(' ')},result[15]];
 }
 if(ep48){
  const fixes=[
   [0,'studied it.','仔细观察。脸上','仔细观察。莫布脸上'],
   [1,'It will be my honor, Your Majesty','能见证您大人的胜利是我的荣幸。','这是我的荣幸，陛下。'],
   [3,'thrusting the wriggling gray creature toward Slib','朝斯利布推去','伸到斯利布面前'],
   [3,'B-but how, Your Majesty?','可，但是，陛下。','可、可怎么做到呢，陛下？'],
   [14,'magical energy leave its body','神奇的能量','魔法能量'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 48 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  assert(result[4].translation.split('莫博').length===3,'Episode 48 name changed');
  result[4].translation=result[4].translation.replaceAll('莫博','莫布');
  return result;
 }
 if(ep47){
  const fixes=[
   [0,'opened all the cells','打开了所有监狱','打开了所有牢房'],
   [0,'stronger Reds','强壮的红魔法师','魔力较强的红魔法师'],
   [6,'and all the rebels','所有的反抗者','所有反抗军成员'],
   [7,"said Uncle Gar, who had just walked over",'刚走过来的加尔叔叔红着眼圈说道','刚走过来的加尔叔叔说道'],
   [9,'Still weakened from the leech treatments','由于受到水蛭治疗的影响，他对人群轻声说话。','他被水蛭折磨后还很虚弱，便轻声对众人说。'],
   [12,'Perched at the very top','在最顶部坐着一个奇怪的物体。','机器顶上架着一个奇怪的东西。'],
   [13,'a basin of dark water','一个黑水的盆子','一盆黑水'],
   [14,'flanked by several ugly trolls','莫布和几个丑陋的巨魔并肩走来','莫布走过来，两旁跟着几个丑陋的巨魔'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 47 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep46){
  const fixes=[
   [1,'unbelievably stubborn','这么不可思议地固执','这么固执'],
   [1,'a hard shove in return','伸手回击了她，一把将她推倒','伸手猛推了她一把'],
   [2,'Stay down!', '边喊边冲到她旁边的地板上','一边喊，一边扑倒在她身旁'],
   [3,'suction cups for feet','腿部有吸盘','脚上有吸盘'],
   [3,'pulled its snout out','抽出自己的鼻子','拔出自己的尖嘴'],
   [5,"leech treatment",'没有成为莫布的水蛭治疗的受害者','没再被莫布拿水蛭折磨'],
   [7,"Some of Boz's other Magic Master friends",'更远处的牢房里，博兹','更远处的牢房里。博兹'],
   [12,'The blob Wyssa had brought','维萨带来的泡泡','维萨带来的那团黏液'],
   [13,'Energy sizzled','能量从莫布的手中迸发而出。伴随着一个低沉的声音','能量滋滋作响，从莫布手中迸出。伴着一声低沉的轰鸣'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 46 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep45){
  const fixes=[
   [0,'tiny dragon that was harassing Zing','一只正在骚扰辛的微小龙','一条正在袭扰辛的小龙'],
   [3,'Gliss said, sobbing','格莉丝哭诉','格莉丝抽泣着说'],
   [8,'sent a sizzle of energy','莫布向斯利布发出一阵能量的脉动。','莫布朝斯利布射出一股滋滋作响的能量。'],
   [11,'Family Spells class','家庭魔法课','家用咒语课'],
   [12,"from this exact moment",'赞从这一刻起专注于博兹的脸','赞集中精神，回想博兹那一刻的脸'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 45 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep44){
  const names=[
   [0,'The blob spread out'],[1,'kept closing in'],[2,'shooting flames at the blob'],[3,'The blob followed'],[4,'flying above the blob'],[6,'left the blob far behind']
  ];
  for(const [i,en] of names){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.includes('泡泡'),'Episode 44 creature wording anchor changed');
   row.translation=row.translation.replaceAll('泡泡','黏液');
  }
  const fixes=[
   [1,'began whistling','开始鸣叫','吹起了口哨'],
   [8,'the grinning white skull perched on top','上面耸立的白色微笑骷髅','装置顶上咧着嘴的白色骷髅头'],
   [12,'He took one hand off the skull','他用一只手离开骷髅','他松开一只握着骷髅头的手'],
   [13,"What's happening to you?",'你到底发生了什么？','你这是怎么了？'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 44 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const ends=[1,2,4,5,6,7,8,9,10,11,12,13,15];let previous=0;
  return ends.map(end=>{const group=result.slice(previous,end);previous=end;return {id:'panel'+end,text:group.map(x=>x.text).join(' '),translation:group.map(x=>x.translation).join(' ')};});
 }
 if(ep43){
  const fixes=[
   [2,'eliminated all of them','一个接一个地消除了他们','逐一解除了这些咒语'],
   [7,"closer to it than to Morb's talisman",'那些靠近它而不是靠近莫布护身符的巨魔','那些离它比离莫布的护身符更近的巨魔'],
   [9,'Good point','"好主意"。','"好主意。"'],
   [13,'strange squishing sound','奇怪的吱吱声','奇怪的黏液挤压声'],
   [14,'One of the rebels','一名反抗军抽出她的剑。','一名反抗军成员拔出了剑。'],
   [14,'poked the blob','那个泡泡','那团黏液'],
   [14,'the blob wrenched the sword','泡泡从她手中夺走了剑','那团黏液从她手中夺走了剑'],
   [15,'blob growing bigger','那个泡泡在变大','那团黏液在变大'],
   [15,'blob lunged at her','泡泡向她扑来','黏液向她扑来'],
   [15,'blob oozed closer','那个泡泡正在缓缓逼近','那团黏液正在缓缓逼近'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 43 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const pair=result.slice(3,5);
  return [...result.slice(0,3),{id:'panel5',text:pair.map(x=>x.text).join(' '),translation:pair.map(x=>x.translation).join(' ')},...result.slice(5)];
 }
 if(ep42){
  const fixes=[
   [2,'visible through the trees','树间可见的天空"','从树间露出的一小片天空。"'],
   [3,'spy fly showing you','间谍苍蝇说了什么','间谍苍蝇让你看到了什么'],
   [5,"It's full of Red prisoners now",'现在里面全是红魔法师。','现在里面关满了红魔法师。'],
   [8,'with Zing flying just overhead','辛就在头顶飞翔','辛就在他们头顶飞着。'],
   [9,'bring all those Reds to First City','第一城市','第一城'],
   [9,'I doubt it.','我怀疑这一点。','他大概不担心。'],
   [10,"Perda wasn't reassured.",'反抗者','反抗军'],
   [14,'authority over his subjects','对他的臣民拥有绝对的权威','臣民必须服从他的命令'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 42 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep41){
  const fixes=[
   [2,'what lay beyond','窥见那超越虫洞的景象','看清虫洞另一边的景象'],
   [3,'set his mind spinning','让他的脑海旋转','让他浮想联翩'],
   [5,'This is no place for amateurs','这里不是业余者的地方','这里可不是新手能来的地方'],
   [8,'knothole in the tree','一个结孔','一个树洞'],
   [9,'a blend of swirling colors','融合了一种会旋转的颜色，似乎随着阳光的每一次闪烁而变化','交织着流转的色彩，仿佛随着阳光一闪一闪地变换'],
   [11,'It was now or never','现在就是最好的时机。','错过这次，就没机会了。'],
   [13,'a message moth was fluttering toward him','一只信息飞蛾正向他扑来','一只传信蛾正扑扇着翅膀朝他飞来'],
   [13,'let the message moth go','放飞了信息飞蛾','放飞了传信蛾'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 41 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const pair=result.slice(3,5);
  return [...result.slice(0,3),{id:'panel5',text:pair.map(x=>x.text).join(' '),translation:pair.map(x=>x.translation).join(' ')},...result.slice(5)];
 }
 if(ep40){
  const fixes=[
   [2,'told you I was involved','告诉你于我有关了吧','告诉你这事跟我有关了吧'],
   [4,"Boz's diary","他在阅读博兹的日记时，看到过这个名字，当时正在阅读他父母的旅行。","他读博兹的日记时，在记载父母旅程的地方看到过这个名字。"],
   [6,'There you are!','"你们在这里干什么！"他恼火地说，瞪着维萨。"我不喜欢在我——"','"原来你在这儿！"他瞪着维萨，恼火地说。"你到底在这儿干什么？我可不想费劲找你，尤其是我正——"'],
   [10,'Perda stopped listening','佩达停下来倾听','佩达没再听下去'],
   [11,'gripped by the fury and triumph','被这个邪恶的人的眼中愤怒和胜利所吸引','被他眼中的怒火和得意震住了'],
   [14,"Whatever you do, don't let go","无论你做什么，都不要放开我的手。","不管发生什么，都别松开我的手。"],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 40 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep39){
  const fixes=[
   [1,'a couple huddled together','移动到走廊深处一个紧挨在一起的夫妇身上','落在走廊深处一对依偎在牢房里的夫妇身上'],
   [2,'He never did appreciate you.','他从来就不曾真正珍惜过你。。','他从来就不曾真正珍惜过你。'],
   [3,'ignored and misunderstood','被忽视和误解.','被忽视和误解。'],
   [9,"I'm sure it's nothing",'我相信没什么东西。','肯定没什么。'],
   [14,'dust bugs scuttled off behind a trunk','几只尘螨从一个箱子后面跑了出去','几只灰尘虫飞快地钻到了一个大箱子后面'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 39 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const pair=result.slice(1,3);
  return [result[0],{id:'panel3',text:pair.map(x=>x.text).join(' '),translation:pair.map(x=>x.translation).join(' ')},...result.slice(3)];
 }
 if(ep38){
  const fixes=[
   [3,'especially with Morb so close','莫布就在附近他尽量','莫布就在附近。他尽量'],
   [6,'Is that all you think Voids','你就觉得虚无者就只适合这个吗？','你觉得虚无者只配干这个吗？'],
   [10,'surprised prisoners','惊讶囚犯的叫喊','惊慌失措的囚犯们的叫喊'],
   [11,'the old woman arrived with his sea sponge','带着海绵到达','带着海绵回来'],
   [12,'the whole way back to the forest','一路上，这只喷火鸣龙都死死地抓着不放。','回森林的路上，这只喷火鸣龙都死死地抓着龙背。'],
   [13,'message moth','给他发个消息飞蛾','派只传信蛾给他送个口信'],
   [14,'felt magical energy surround her','感觉到神奇的能量将她包围，她被提了起来','感觉一股魔力裹住了她，把她举到半空'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 38 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  // The original English cue spans the end of panel 8 and the beginning of panel 9.
  const pair=result.slice(7,9);
  return [...result.slice(0,7),{id:'panel9',text:pair.map(x=>x.text).join(' '),translation:pair.map(x=>x.translation).join(' ')},...result.slice(9)];
 }
 if(ep37){
  const fixes=[
   [0,'return the rightful king and queen','让合法的国王和王后回来','让合法的国王和王后复位'],
   [3,'all Voids','所有虚无着','所有虚无者'],
   [7,'steer this fellow','我来操控这只','我来骑这只'],
   [9,'over First City','第一城市的上空','第一城的上空'],
   [12,"thunder charger's electrical bolt",'雷电冲锋龙','雷霆冲锋龙'],
   [13,'Another bolt of electricity','另一道电吉灼烧了辛翅膀的尾端。','又一道闪电烧到了辛的翅尖。'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 37 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep36){
  const fixes=[
   [0,'rushing over to hug them','她叫道着冲过来','她喊着冲过来'],
   [3,'Well, Zann did, anyway','其实是赞是遇到了。不过无所谓。','准确地说，是赞遇到了巨魔。'],
   [4,'good luck finding someone','是啊，很难找到一个足够疯狂的人去接近巨魔并拿走护身符。','是啊，那也得找得到敢去巨魔身上摘护身符的疯子。'],
   [8,"Morb's knees buckled",'莫布的膝盖弯曲','莫布双膝一软'],
   [9,'in all its evil glory','充满了邪魅的荣耀','透着一股令人胆寒的威势'],
   [10,'For a moment he considered','他在一瞬间有考虑召唤维萨。','他有那么一瞬间想过要召唤维萨。'],
   [12,'She was gone when we woke up','格莉丝说："我们醒来的时候她就不见了。','"我们醒来的时候她就不在了。"格莉丝说，"'],
   [14,'no choice but to stay there','按照她要求的呆在那里','按她说的留在这里'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 36 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  // A single original English cue spans the last two official panels.
  const tail=result.slice(13);
  return [...result.slice(0,13),{id:'panel15',text:tail.map(x=>x.text).join(' '),translation:tail.map(x=>x.translation).join(' ')}];
 }
 if(ep35){
  const fixes=[
   [2,'we were in the way','可能根本没注意到我们在路上','可能根本没注意到我们挡在它面前'],
   [6,'time for choice to put an end to what chance has started','现在是选择结束机会开始的事情的时候了','当初事情因偶然而起，现在该由我自己决定结束这一切了'],
   [7,'for a change','有个屋顶遮风挡雨对我这把老骨头来说可真不错','这下总算有个屋顶遮风挡雨了，我这把老骨头也能好过些'],
   [12,'a couple of blocks earlier to catch their breath','他们在前面的几个街区慢慢走，休息了一下。','几个街区前，他们就放慢脚步改为步行，好喘口气。'],
   [13,'the palace under Morb','因为在莫布的控制下，王宫被占领，大多数红魔法师被困在莫布的地牢里','如今王宫已被莫布控制，大多数红魔法师都被关在他的地牢里'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 35 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep34){
  const fixes=[
   [0,"Perda whispered, peering",'佩达低声说道。他朝王座室里看着莫布。','佩达低声问，她探头看着王座室里的莫布。'],
   [3,'but I can','哦，但室我可以。','哦，但是我可以。'],
   [12,'healed their stings','治愈了他们的刺痛','治好了他们的蜇伤'],
   [14,'You can help by finding Fala','你可以找到法拉并告诉她发生了什么。','你们可以这样帮忙：找到法拉，告诉她发生了什么。'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 34 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep33){
  const fixes=[
   [1,"zapping us back to Morb's fortress","把我们送回莫布的堡垒","把我们瞬间转移回莫布的堡垒"],
   [7,"She's not a Red","她不是红魔法师的","她不是红魔法师"],
   [11,"and zapped out","然后突然被瞬间转移了","出来时却是瞬间转移的"],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 33 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const ends=[1,2,3,4,5,6,7,9,10,11,12,13,14];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep32){
  // Scope the layout and translation corrections to C0005590 only.
  const fixes=[
   [0,"sending Teplo's grunts away",'让特普洛的低吼声消散，以便听起来像是来自守卫巨魔的声音','把特普洛的低吼声转移到别处，让它听起来像是守卫巨魔发出来的'],
   [1,'away from the pen','萝卜囚犯们还在奔跑，引开巨魔们。','萝卜囚犯们还在奔跑，把巨魔们引离了围栏。'],
   [11,"grabbing the old woman's hand",'他说着抓住老人的手','他说着抓住老妇人的手'],
   [14,'while I was a prisoner','作囚徒时','被关押时'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 32 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  // The English cue crossing panels 6/7 retains its original time boundaries.
  const ends=[1,2,3,4,5,7,8,9,10,11,12,13,14,15];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep31){
  const fixes=[
   [11,'dimmed the view of the prisoners','模糊了囚犯的视线','让囚犯的身影变得模糊'],
   [12,"he didn't pull away as Zann focused",'但是赞正专注于他的能量，所以他并没有后退。','赞集中自己的能量，特普洛却没有抽回手。'],
  ];
  for(const [i,en,oldText,newText] of fixes){
   const row=result[i];assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 31 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  return result;
 }
 if(ep30){
  for(const [i,en,oldText,newText] of [
   [1,'made it to the zoo','我从未到过动物园。','我没能到动物园。'],
   [9,'outvoted','恐怕你已经被人投票反对了。','恐怕多数人不同意你的意见。']
  ]){
   const row=result[i];assert(row.text.includes(en)&&row.translation.split(oldText).length===2,'Episode 30 translation correction anchor changed');
   row.translation=row.translation.replace(oldText,newText);
  }
  const ends=[1,2,3,4,5,6,7,8,9,10,11,12,13,15,16];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep29){
  const row=result[10],typo='她是他这一代最强大的魔法大师之一';
  assert(row.text.includes('of her generation')&&row.translation.split(typo).length===2,'Episode 29 translation correction anchor changed');
  return result.map((x,i)=>i===10?{...x,translation:x.translation.replace(typo,'她是她那一代最强大的魔法大师之一')}:x);
 }
 if(ep28){
  const row=result[4],typo='这真个精彩的故事。';
  assert(row.text.includes("quite a tale")&&row.translation.split(typo).length===2,'Episode 28 translation correction anchor changed');
  return result.map((x,i)=>i===4?{...x,translation:x.translation.replace(typo,'这真是个精彩的故事。')}:x);
 }
 if(ep27){
  const fixes=[
   [3,'Except older, of course','只是，当然，看起来更大一些','当然，你长大了一些'],
   [14,'Teplo waved a hand','特普挥了挥手','特普洛挥了挥手'],
  ];
  for(const [i,en,typo,zh] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(typo).length===2,'Episode 27 translation correction anchor changed');
   row.translation=row.translation.replace(typo,zh);
  }
  return result;
 }
 if(ep26){
  // The translated panel break between 11 and 12 falls inside an English cue.
  const ends=[1,2,3,4,5,6,7,8,9,10,12,13,14,15];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep25){
  const fixes=[
   [5,'some kind of magical genius','尤其是特普洛，他听说是某种神奇的天才','尤其是特普洛，据说他是个魔法天才'],
   [11,'just starting to worry','我要开始担心了','我刚开始担心呢'],
  ];
  for(const [i,en,typo,zh] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(typo).length===2,'Episode 25 translation correction anchor changed');
   row.translation=row.translation.replace(typo,zh);
  }
  return result;
 }
 if(ep24){
  const fixes=[
   [3,'Morb has changed his method','莫布博改变了他的手法','莫布改变了他的手法'],
   [6,"think much of Slib",'约格并不怎么看得起斯利布','尤格并不怎么看得起斯利布'],
  ];
  for(const [i,en,typo,zh] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(typo).length===2,'Episode 24 translation correction anchor changed');
   row.translation=row.translation.replace(typo,zh);
  }
  return result;
 }
 if(ep23){
  const fixes=[
   [0,'Zing disappeared!','嗖！疾风消失了！','嗖！辛消失了！'],
   [2,"And we're just a bunch of kids",'佩达补充道，"不值得冒险。','"我们只是一群孩子，"佩达补充道。"不值得冒险。'],
   [3,"be the only way to get out of a room",'瞬间准一不能是','瞬间转移不可能是'],
  ];
  for(const [i,en,typo,zh] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(typo).length===2,'Episode 23 translation correction anchor changed: '+i+' '+row.text.includes(en)+' '+row.translation.includes(typo));
   row.translation=row.translation.replace(typo,zh);
  }
  return result;
 }
 if(ep22){
  const fixes=[
   [1,'Your Majesties?','诸位大人？','两位陛下？'],
   [8,"time to think about it though. Almost everyone",'思考这个问题几乎每个人','思考这个问题。几乎每个人'],
   [10,'Slib grabbed it.','斯利夫拿走它。','斯利布拿走它。'],
  ];
  for(const [i,en,typo,zh] of fixes){
   const row=result[i];
   assert(row.text.includes(en)&&row.translation.split(typo).length===2,'Episode 22 translation correction anchor changed');
   row.translation=row.translation.replace(typo,zh);
  }
  return result;
 }
 if(ep21){
  const row=result[15], typo='其他人都都冰结或失去了知觉。';
  assert(row.text.includes('Everyone else was frozen or unconscious.')&&row.translation.split(typo).length===2,'Episode 21 translation correction anchor changed');
  return result.map((x,i)=>i===15?{...x,translation:x.translation.replace(typo,'其他人都冻住了，或失去了知觉。')}:x);
 }
 if(ep15){
  // The official translation's single garbled name wrongly interrupts "when Boz is safe".
  const row=result[13];const typo='等博赞全后';
  assert(row.text.includes('when Boz is safe')&&row.translation.split(typo).length===2,'Episode 15 translation correction anchor changed');
  return result.map((x,i)=>i===13?{...x,translation:x.translation.replace(typo,'等博兹安全后')}:x);
 }
 if(ep1||ep4||ep8||ep10||ep11||ep13||ep18||ep20||ep21||ep22)return result;
 if(ep14){
  const ends=[1,3,4,5,6,7,8,9,10,11,12,13,14,15,16];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep17){
  const row=result[5], typo='那个高个子刚进来走进来';
  assert(row.text.includes('The tall guy just came in')&&row.translation.split(typo).length===2,'Episode 17 translation correction anchor changed');
  return result.map((x,i)=>i===5?{...x,translation:x.translation.replace(typo,'那个高个子刚走进来')}:x);
 }
 if(ep19){
  const ends=[1,2,3,4,5,6,7,8,10,11,12,13,14,15,16];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep16){
  const ends=[1,2,3,4,5,6,7,8,9,11,12,13,14,15];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep12){
  // The eleven-to-thirteen panel block crosses existing English cue edges.
  const ends=[1,2,3,4,5,6,7,8,9,10,13,14,15];let prior=0;
  return ends.flatMap(end=>{const g=result.slice(prior,end);prior=end;
   const row={id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};
   if(end!==13)return [row];
   // Split where both official versions reach the same episode-12 cue edge.
   const en=row.text.indexOf('Zann grimaced.'), zh=row.translation.indexOf('赞面露苦涩。');
   assert(en>0&&zh>0&&row.text.indexOf('Zann grimaced.',en+1)<0&&row.translation.indexOf('赞面露苦涩。',zh+1)<0,'Episode 12 re-anchor changed');
   return [{id:'panel13a',text:row.text.slice(0,en).trim(),translation:row.translation.slice(0,zh).trim()},{id:'panel13b',text:row.text.slice(en),translation:row.translation.slice(zh)}];
  });
 }
 if(ep9){
  // Official panels 3 and 4 cross a single English cue boundary.
  const ends=[1,2,4,5,6,7,8,9,10,11,12,13,14,15,16];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep7){
  // In the official text, panels 7 and 8 cross a single English cue.
  const ends=[1,2,3,4,5,6,8,9,10,11,12,13,14,15,16];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep6){
  // Adjacent official panels 2 and 3 cross one original English subtitle cue.
  const ends=[1,3,4,5,6,7,8,9,10,11,12,13,14,15];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep5){
  // In the approved episode only, two official panels share one complete cue.
  // Fix the Chinese name at an audible exclamation and an unmistakable typo.
  assert(result[11].text.includes('scratching at the door. Zing!')&&result[11].translation.includes('门口有刮擦声。嗖！'),'Reviewed Zing name anchor changed');
  assert(result[12].text.includes('not moving')&&result[12].translation.includes('动不聊了'),'Reviewed typo anchor changed');
  result[11].translation=result[11].translation.replace('门口有刮擦声。嗖！','门口有刮擦声。是辛！');
  result[12].translation=result[12].translation.replace('动不聊了','动不了了');
  const ends=[1,2,3,4,5,6,7,8,10,11,12,13,14,15,16];let previous=0;
  return ends.map(end=>{const g=result.slice(previous,end);previous=end;return {id:'panel'+end,text:g.map(x=>x.text).join(' '),translation:g.map(x=>x.translation).join(' ')};});
 }
 if(ep3){
  // Episode 3: the lamp sentence spans two official panels. Keep exact
  // English token order; join only those panels before aligning the cues.
  const wrongName=result[2];
  assert(wrongName.text.includes('Zing was perfect for Zann')&&wrongName.translation.includes('但是振对赞来说是完美的')&&wrongName.translation.includes('振的突袭'),'Reviewed Red Magic character name anchors changed');
  wrongName.translation=wrongName.translation.replace('但是振对赞','但是辛对赞').replace('振的突袭','辛的突袭').replace('它们花了几个小时在一起','他们花了几个小时在一起');
  const ends=[1,2,3,4,5,7,8,9,10,11,12,13,14,15];
  let prev=0;
  return ends.map(i=>{const group=result.slice(prev,i);prev=i;return {id:'panel'+i,text:group.map(x=>x.text).join(' '),translation:group.map(x=>x.translation).join(' ')};});
 }
 // Two explicitly reviewed translation corrections: restore the original
 // English negation and a short action absent from the Chinese paragraph.
 const a=result[12],b=result[16];
 assert(words(a.text).slice(0,9).join(' ')==='i m not the one who should be afraid'&&a.translation.startsWith('"我才是该害怕的人。"'),'First reviewed correction anchors changed');
 a.translation=a.translation.replace('"我才是该害怕的人。"','"该害怕的可不是我。"');
 assert(b.text.includes('Zann jumped back just in time.')&&b.translation.includes('一道火焰劈下，烧焦了他刚才站立的地方。'),'Second reviewed correction anchors changed');
 b.translation=b.translation.replace('一道火焰劈下，烧焦了他刚才站立的地方。','赞及时向后一跳。一道火焰劈下，烧焦了他刚才站立的地方。');
 const ends=[1,2,3,4,5,6,7,8,9,11,12,14,16,17];
 let prev=0;
 return ends.map(i=>{const group=result.slice(prev,i);prev=i;return {id:'panel'+i,text:group.map(x=>x.text).join(' '),translation:group.map(x=>x.translation).join(' ')};});
}
