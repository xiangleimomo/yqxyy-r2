export function selectMovieRegistrations(rows,prior=null,explicit=''){
 const map=r=>{if(!Array.isArray(r))throw Error('Invalid movie subtitle registry');let out=new Map();for(const item of r){const id=item?.movie_resource_id;if(typeof id!=='string'||!/^tmdb-movie-[1-9][0-9]*$/.test(id)||out.has(id))throw Error('Invalid or duplicate movie subtitle resource');out.set(id,item)}return out};
 const current=map(rows);
 if(explicit){if(!current.has(explicit))throw Error('Exact movie source registration missing');return [current.get(explicit)]}
 if(prior===null)return rows;
 const old=map(prior);
 return rows.filter(r=>JSON.stringify(r)!==JSON.stringify(old.get(r.movie_resource_id)));
}
