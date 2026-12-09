import {makeHandler} from './handler.mjs';
Deno.serve(makeHandler({env:name=>Deno.env.get(name)}));
