import {AwsClient} from "npm:aws4fetch@1.0.20";
import {makeStore} from './r2.mjs';
import {makeHandler} from './handler.mjs';
const env=(name:string)=>Deno.env.get(name)||"";
const accessKeyId=env("R2_WRITE_ACCESS_KEY_ID")||env("R2_ACCESS_KEY_ID"),secretAccessKey=env("R2_WRITE_SECRET_ACCESS_KEY")||env("R2_SECRET_ACCESS_KEY");
const store=makeStore({client:new AwsClient({accessKeyId,secretAccessKey,service:"s3",region:"auto"}),endpoint:env("R2_ENDPOINT"),bucket:env("R2_BUCKET")});
Deno.serve(makeHandler({env,store}));
