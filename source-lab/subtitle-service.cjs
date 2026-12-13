// SPDX-License-Identifier: AGPL-3.0-only
const core=require("./core.js");
const aliases=require("./subtitle-films.json");
const {createPublicSubtitles: create}=require("../assets/video-study/subtitle-lookup.js");
module.exports={createPublicSubtitles:(read,fetcher)=>create(read,fetcher,core,aliases)};
