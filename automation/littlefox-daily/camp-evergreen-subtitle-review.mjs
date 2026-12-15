import assert from 'node:assert/strict';
import {bilingualTextParagraphs} from './core.mjs';

export const campEvergreenReviewProfile='camp_evergreen_official_translation_review_v1';
const corrections=new Map([
 ['C0013262',{episode:2,count:39,p:'p4',anchor:/\bCabin 6\b/,before:'七号小屋',after:'六号小屋'}],
 ['C0013278',{episode:18,count:43,p:'p41',anchor:/\ball the ice cream\b/i,before:'吃不完的吃冰激凌',after:'吃不完的冰激凌'}]
]);
export function alignReviewedCampTranslation(m,original,translated){
 const c=corrections.get(m.fc_id);
 assert(m.translationProfile===campEvergreenReviewProfile&&m.seriesId==='little-fox-camp-evergreen-fs0178'&&c&&m.episodeNumber===c.episode,'Unexpected Camp Evergreen correction profile');
 const rows=bilingualTextParagraphs(original,translated);
 assert.equal(rows.length,c.count,'Official Camp paragraph count changed');
 const row=rows.find(r=>r.id===c.p);
 assert(row&&c.anchor.test(row.text)&&row.translation.split(c.before).length===2,'Reviewed Camp source wording changed');
 row.translation=row.translation.replace(c.before,c.after);
 return rows;
}
