import worker from "../../../community-service/worker.js";

// Pages Functions run under the site origin. The audio Worker remains separate.
export async function onRequest(context) {
 const url=new URL(context.request.url);
 url.pathname=url.pathname.replace(/^\/api\/community(?=\/|$)/,"")||"/";
 const request=new Request(url,context.request);
 return worker.fetch(request,{...context.env,PUBLIC_API_BASE:new URL(context.request.url).origin+"/api/community"});
}
