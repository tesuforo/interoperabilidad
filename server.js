const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns').promises;
const { URL } = require('url');

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 4002);
const MAX_BODY = 10 * 1024 * 1024;
const sessions = new Map();

function loadDotEnv(){
  const file = path.join(ROOT,'.env');
  if(!fs.existsSync(file)) return;
  for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
    const m=line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if(!m || m[2]==='') continue;
    let v=m[2];
    if((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'"))) v=v.slice(1,-1);
    if(process.env[m[1]]===undefined) process.env[m[1]]=v;
  }
}
loadDotEnv();

const send=(res,status,body,type='application/json; charset=utf-8')=>{
  res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(type.includes('json')?JSON.stringify(body,null,2):body);
};
const safeJson=t=>{try{return JSON.parse(t)}catch{return null}};
const readBody=req=>new Promise((resolve,reject)=>{let data='';req.on('data',c=>{data+=c;if(Buffer.byteLength(data)>MAX_BODY){reject(new Error('Payload demasiado grande'));req.destroy();}});req.on('end',()=>resolve(data));req.on('error',reject);});
const parseBody=async req=>safeJson(await readBody(req))||{};
const redactedHeaders=h=>Object.fromEntries(Object.entries(h||{}).map(([k,v])=>[k,/authorization|subscription|secret|api[-_]?key/i.test(k)?'***':v]));
const cleanup=()=>{const now=Date.now();for(const [id,s] of sessions) if(now-s.createdAt>2*60*60*1000) sessions.delete(id)};
setInterval(cleanup,15*60*1000).unref();

function envDefaults(){
  return {
    baseUrl: process.env.IHCE_BASE_URL || 'https://sandbox.ihcecol.gov.co/ihce',
    tenantId: process.env.IHCE_TENANT_ID || '3d4b3d76-b910-426c-bd8f-bd964e3e1b53',
    scope: process.env.IHCE_SCOPE || 'api://ca9a5155-3135-4e44-a644-b92175eb4d21/.default',
    clientId: process.env.IHCE_CLIENT_ID || "",
    hasClientId: !!process.env.IHCE_CLIENT_ID,
    hasClientSecret: !!process.env.IHCE_CLIENT_SECRET,
    hasSubscriptionKey: !!process.env.IHCE_SUBSCRIPTION_KEY
  };
}

async function getToken(config){
  const tenantId=config.tenantId||process.env.IHCE_TENANT_ID;
  const clientId=config.clientId||process.env.IHCE_CLIENT_ID;
  const clientSecret=config.clientSecret||process.env.IHCE_CLIENT_SECRET;
  const scope=config.scope||process.env.IHCE_SCOPE;
  if(!tenantId||!clientId||!clientSecret||!scope) throw Object.assign(new Error('Faltan Tenant ID, Client ID, Client Secret o Scope.'),{status:400});
  const tokenUrl=`https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`;
  const body=new URLSearchParams({grant_type:'client_credentials',client_id:clientId,client_secret:clientSecret,scope});
  const started=Date.now();
  try{
    const r=await fetch(tokenUrl,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body,signal:AbortSignal.timeout(30000)});
    const text=await r.text(); const data=safeJson(text)||text;
    if(!r.ok){
      const azureCode=typeof data==='object'?data.error:null;
      let diagnostic={title:'No fue posible obtener el token',layer:'OAuth2 / Microsoft Entra ID',severity:'error',cause:extractRemoteMessage(data)||`HTTP ${r.status}`,action:'Verifica Tenant ID, Client ID, Client Secret y Scope.'};
      if(azureCode==='invalid_client'){
        const desc=extractRemoteMessage(data)||'';
        const aad=(desc.match(/AADSTS\d+/i)||[])[0]||null;
        diagnostic.title=aad==='AADSTS7000215'?'Client Secret rechazado por Microsoft':'Client ID o Client Secret no válidos';
        diagnostic.cause=desc||'Microsoft Entra ID rechazó las credenciales de la aplicación.';
        diagnostic.action=aad==='AADSTS7000215'
          ? 'El Client ID fue identificado, pero el secreto enviado no es válido para esa aplicación. Verifica que sea el Secret VALUE (no el Secret ID), que corresponda al mismo ambiente y que no haya sido rotado o revocado. Si coincide con la credencial entregada, solicita validación/regeneración al administrador de IHCE.'
          : 'Confirma que estás usando las credenciales del mismo ambiente y que el Client Secret no esté vencido ni copiado con espacios.';
        diagnostic.azureCode=aad;
        diagnostic.clientId=clientId;
        diagnostic.supportResponse=aad==='AADSTS7000215'
          ? `Buen día. Continuando con las pruebas de interoperabilidad IHCE en ambiente ${config.environment==='production'?'Producción':'Sandbox/Preproducción'}, la solicitud OAuth2 mediante client_credentials llega correctamente a Microsoft Entra ID, pero el Client Secret es rechazado con ${aad}.\n\nClient ID: ${clientId}\nHTTP: ${r.status}\nDetalle: ${desc}\n\nAgradecemos validar que el Client Secret VALUE actualmente asociado a este Client ID continúe activo y corresponda a la credencial entregada. En caso de haber sido rotado, revocado o regenerado, agradecemos suministrar/actualizar la credencial por el canal seguro correspondiente. Por seguridad, no incluimos el Client Secret en este mensaje.`
          : null;
      }
      if(azureCode==='invalid_scope'){diagnostic.title='Scope no válido';diagnostic.action='Usa exactamente el Scope entregado para ese ambiente. No mezcles el Scope de preproducción con producción.'}
      if(azureCode==='unauthorized_client'){diagnostic.title='Aplicación no autorizada';diagnostic.action='La aplicación existe, pero no está autorizada para este flujo o recurso. Revisa permisos asignados por MinSalud.'}
      return {ok:false,status:r.status,ms:Date.now()-started,tokenUrl,data,diagnostic};
    }
    return {ok:true,status:r.status,ms:Date.now()-started,tokenUrl,accessToken:data.access_token,expiresIn:data.expires_in,tokenType:data.token_type||'Bearer',diagnostic:{title:'Token obtenido',layer:'OAuth2 / Microsoft Entra ID',severity:'success',cause:'Microsoft Entra ID aceptó las credenciales.',action:'Continúa con la prueba del API Gateway.'}};
  }catch(err){
    return {ok:false,status:0,ms:Date.now()-started,tokenUrl,data:null,diagnostic:diagnoseNetworkError(err,tokenUrl)};
  }
}

function requireSession(id){
  const s=sessions.get(id); if(!s) throw Object.assign(new Error('Sesión de autenticación no encontrada. Obtén un token nuevamente.'),{status:401});
  return s;
}
function validateBaseUrl(value){
  const u=new URL(value); if(!['https:','http:'].includes(u.protocol)) throw new Error('El endpoint debe usar http o https.'); return u;
}
function joinUrl(baseUrl, apiPath){
  const base=String(baseUrl).replace(/\/+$/,'');
  const p=String(apiPath||'').replace(/^\/+/, '');
  return `${base}/${p}`;
}
function extractRemoteMessage(data){
  if(!data) return null;
  if(typeof data==='string') return data.slice(0,1200);
  if(data.error_description) return data.error_description;
  if(data.error?.message) return data.error.message;
  if(typeof data.error==='string') return data.error;
  if(data.message) return data.message;
  if(data.resourceType==='OperationOutcome' && Array.isArray(data.issue)){
    return data.issue.map(i=>i.diagnostics||i.details?.text||i.code).filter(Boolean).join(' | ');
  }
  return null;
}

function diagnose(status,data,ctx={}){
  const remote=extractRemoteMessage(data);
  const d={
    title:'Respuesta recibida',
    cause:'La operación terminó con una respuesta del servicio.',
    action:'Revisa el detalle técnico y la respuesta retornada por IHCE.',
    layer:'IHCE',
    severity: status>=200&&status<300 ? 'success' : 'error',
    remoteMessage:remote
  };

  if(data?.resourceType==='OperationOutcome' && data.issue?.some(i=>['error','fatal'].includes(i.severity))){
    const codes=data.issue.flatMap(i=>(i.details?.coding||[]).map(c=>c.code)).filter(Boolean);
    return {...d,severity:'error',title:codes.includes('MPI-005')?'Paciente no validado — MPI-005':'OperationOutcome FHIR — '+(codes.join(', ')||status),cause:remote||'Validación FHIR no completada',layer:codes.includes('MPI-005')?'MPI / EVOL':'FHIR / Datos',action:codes.includes('MPI-005')?'Verifica el identificador y reintenta cuando EVOL esté disponible.':'Revisa los detalles de OperationOutcome.',codes};
  }
  if(status>=200&&status<300){
    d.title='Prueba correcta';
    d.cause='IHCE aceptó la solicitud y respondió correctamente.';
    d.action='Puedes continuar con la siguiente prueba del flujo.';
    d.severity='success';
    return d;
  }
  if(status===400 && /Unspecified header\s+[^\s]+\s+is not allowed/i.test(remote||'')){
    const m=(remote||'').match(/Unspecified header\s+([^\s]+)\s+is not allowed/i);
    const header=m?.[1]||'desconocido';
    d.title='Header HTTP no permitido por IHCE';
    d.cause=`El API Gateway rechazó el encabezado ${header}. La solicitud todavía no llegó a la validación FHIR de la operación.`;
    d.action=`El cliente debe omitir el header ${header}. Esta versión usa http/https nativo de Node para evitar headers automáticos agregados por fetch.`;
    d.layer='API Gateway / Headers';
  } else if(status===400){
    d.title='Solicitud FHIR no aceptada';
    d.cause='IHCE recibió la petición, pero encontró parámetros, tipos de documento, estructura JSON/FHIR o valores inválidos.';
    d.action='Revisa el OperationOutcome, el body enviado, nombres de parámetros, tipo de documento y formato de identificadores.';
    d.layer='FHIR / Datos';
  } else if(status===401){
    d.title='Token ausente, inválido o vencido';
    d.cause='El API Gateway no pudo validar la autenticación enviada.';
    d.action='Obtén un token nuevo y verifica Tenant ID, Client ID, Client Secret y Scope.';
    d.layer='OAuth2';
  } else if(status===403){
    d.title='Autenticado, pero sin permiso';
    d.cause='El token puede ser válido, pero la aplicación no está autorizada para esta operación o la llave APIM no corresponde al ambiente.';
    d.action='Verifica Ocp-Apim-Subscription-Key, ambiente, permisos asignados a la aplicación y que la llave sea la de Sandbox/Producción correcta.';
    d.layer='APIM / Autorización';
  } else if(status===404){
    d.title='Operación o ruta no encontrada';
    d.cause='El endpoint respondió, pero la ruta solicitada no existe en ese ambiente o está escrita de forma diferente.';
    d.action='Verifica Endpoint IHCE, ruta FHIR y nombre de la operación ($consultar-..., $enviar-...).';
    d.layer='Endpoint / Ruta';
  } else if(status===405){
    d.title='Método HTTP incorrecto';
    d.cause='La ruta existe, pero no acepta el método usado.';
    d.action=`Verifica si esta operación debe usar GET, POST, PUT, PATCH o DELETE. Método enviado: ${ctx.method||'desconocido'}.`;
    d.layer='HTTP';
  } else if(status===408 || status===504){
    d.title='Tiempo de espera agotado';
    d.cause='El servicio no respondió dentro del tiempo esperado.';
    d.action='Reintenta. Si persiste, valida conectividad, disponibilidad del servicio y tiempos de respuesta del ambiente IHCE.';
    d.layer='Red / IHCE';
  } else if(status===409){
    d.title='Conflicto con el recurso';
    d.cause='La operación entra en conflicto con el estado actual del recurso o con un registro existente.';
    d.action='Revisa identificadores, versiones, duplicidad y reglas de negocio reportadas en la respuesta.';
    d.layer='FHIR / Negocio';
  } else if(status===415){
    d.title='Content-Type no soportado';
    d.cause='IHCE no aceptó el formato declarado para el body.';
    d.action='Usa application/fhir+json salvo que la operación oficial indique otro Content-Type.';
    d.layer='HTTP / FHIR';
  } else if(status===422){
    d.title='FHIR sintácticamente recibido, pero no procesable';
    d.cause='La estructura llegó al servicio, pero incumple validaciones semánticas o reglas del perfil.';
    d.action='Revisa perfiles, campos obligatorios, terminologías, cardinalidades y el OperationOutcome.';
    d.layer='FHIR / Validación';
  } else if(status===429){
    d.title='Demasiadas solicitudes';
    d.cause='El API Gateway aplicó limitación temporal de tráfico.';
    d.action='Espera antes de repetir la prueba y evita ejecutar múltiples solicitudes simultáneas.';
    d.layer='APIM';
  } else if(status>=500 && /HTTP Error 500\.30|ASP\.NET Core app failed to start/i.test(remote||'')){
    d.title='ASP.NET Core remoto no pudo iniciar (500.30)';
    d.cause='La infraestructura remota devolvió una página HTML de error de arranque de ASP.NET Core. No es un error del Node.js local ni un OperationOutcome FHIR.';
    d.action='Prueba Gateway y otra operación por separado. Si una operación falla, reporta su URL, hora UTC y código 500.30 al soporte IHCE. No cambies credenciales ni payload sin evidencia adicional.';
    d.layer='Servicio remoto / ASP.NET Core';
    d.remoteMessage='HTTP Error 500.30 - ASP.NET Core app failed to start';
  } else if(status>=500){
    d.title='Error del servicio remoto';
    d.cause='IHCE o uno de sus servicios dependientes respondió con un error interno.';
    d.action='Conserva el HTTP, hora, URL y respuesta técnica para reportarlo; reintenta para descartar una falla temporal.';
    d.layer='IHCE / Servicio remoto';
  }
  return d;
}

function explain(status,data,ctx={}){ return diagnose(status,data,ctx).cause; }
function summarizeFhir(data){
  if(!data||typeof data!=='object') return null;
  if(data.resourceType==='OperationOutcome'&&Array.isArray(data.issue)){
    return data.issue.map(i=>({severity:i.severity,code:i.code,details:i.details?.text||null,diagnostics:i.diagnostics||null,expression:i.expression||null,location:i.location||null}));
  }
  return null;
}

function diagnoseNetworkError(err,url){
  const msg=String(err?.message||err||'Error de red');
  const cause=err?.cause;
  const code=cause?.code||err?.code||null;
  const out={
    title:'No fue posible conectarse con el servicio',
    cause:msg,
    action:'Verifica internet, DNS, firewall, proxy, certificado TLS y que el endpoint sea accesible desde este equipo.',
    layer:'Red / TLS / DNS',
    severity:'error',
    technicalCode:code,
    url
  };
  if(code==='ENOTFOUND'||code==='EAI_AGAIN'){out.title='No se pudo resolver el dominio';out.action='Fallo DNS local o transitorio. Ejecuta Resolve-DnsName sandbox.ihcecol.gov.co y Test-NetConnection sandbox.ihcecol.gov.co -Port 443. Verifica VPN, proxy o DNS de la red. No cambies las credenciales.'}
  if(code==='ECONNREFUSED'){out.title='Conexión rechazada';out.action='El host respondió pero no acepta conexiones en ese puerto. Verifica endpoint, proxy o firewall.'}
  if(code==='ETIMEDOUT'||code==='UND_ERR_CONNECT_TIMEOUT'){out.title='Tiempo de conexión agotado';out.action='Verifica conectividad, VPN/proxy/firewall o disponibilidad del servicio IHCE.'}
  if(/certificate|cert|tls|ssl/i.test(msg) || /CERT|TLS|SSL/.test(code||'')){out.title='Problema de certificado TLS';out.action='Revisa certificados corporativos, inspección SSL/proxy y vigencia de la cadena de confianza.'}
  return out;
}

function controlledRequest(urlString,method,headers,body=null,timeout=60000){
  return new Promise((resolve,reject)=>{
    const target=new URL(urlString);
    const client=target.protocol==='https:'?https:http;
    const started=Date.now();
    const req=client.request({
      protocol:target.protocol,
      hostname:target.hostname,
      port:target.port||undefined,
      path:target.pathname+target.search,
      method,
      headers
    },res=>{
      let raw='';
      res.on('data',chunk=>{ raw+=chunk; });
      res.on('end',()=>resolve({
        status:res.statusCode||0,
        statusText:res.statusMessage||'',
        headers:res.headers,
        text:raw,
        ms:Date.now()-started
      }));
    });
    const timer=setTimeout(()=>req.destroy(Object.assign(new Error(`Tiempo de espera de ${timeout/1000} segundos agotado`),{code:'ETIMEDOUT'})),timeout);
    req.on('close',()=>clearTimeout(timer));
    req.on('error',reject);
    if(body!==null && body!==undefined && body!=='') req.write(body);
    req.end();
  });
}

async function ihceCall(payload){
  const s=requireSession(payload.sessionId);
  const baseUrl=payload.baseUrl||s.baseUrl; if(baseUrl!==s.baseUrl) throw Object.assign(new Error('El ambiente cambió: autentícate nuevamente.'),{status:400});
  if(baseUrl !== "https://sandbox.ihcecol.gov.co/ihce") throw Object.assign(new Error("v3.8: llamadas habilitadas exclusivamente a Sandbox."),{status:403});
  validateBaseUrl(baseUrl);
  const method=String(payload.method||'POST').toUpperCase();
  const url=joinUrl(baseUrl,payload.path||'');

  // IMPORTANTE: se usa http/https nativo en lugar de fetch para que Node
  // no agregue encabezados automáticos (p. ej. Accept-Language) rechazados
  // por el API Gateway de IHCE.
  const headers={
    'Accept':'application/fhir+json, application/json',
    'Authorization':`Bearer ${s.accessToken}`
  };
  const subscriptionKey=payload.subscriptionKey||s.subscriptionKey||process.env.IHCE_SUBSCRIPTION_KEY;
  if(subscriptionKey) headers['Ocp-Apim-Subscription-Key']=subscriptionKey;
  if(payload.apiKey) headers['x-functions-key']=payload.apiKey;

  let body=null;
  if(!['GET','HEAD'].includes(method) && payload.body!==undefined && payload.body!==null && payload.body!==''){
    headers['Content-Type']=payload.contentType||'application/fhir+json';
    body=typeof payload.body==='string'?payload.body:JSON.stringify(payload.body);
    headers['Content-Length']=Buffer.byteLength(body);
  }

  const started=Date.now();
  const isWrite=method==='POST'&&/\$enviar-rda/.test(url);
  const timeout=/\$enviar-rda-consulta/.test(url)?120000:60000;
  try{
    let r;
    let networkRetry=false;
    try { r=await controlledRequest(url,method,headers,body,timeout); }
    catch(firstError) {
      // Un solo reintento en fallo DNS transitorio. Nunca se reintentan escrituras
      // potenciales: un envío clínico podría haberse procesado antes del error.
      const code=firstError?.code||firstError?.cause?.code;
      const safeRead=method==='GET'||(method==='POST' && /^\/(Practitioner\/\$consultar-profesional-salud|Patient\/\$consultar-paciente-(exacto|similar)|Composition\/\$consultar-rda-paciente)$/.test(String(payload.path||'')));
      if(!safeRead||!['ENOTFOUND','EAI_AGAIN'].includes(code))throw firstError;
      await new Promise(resolve=>setTimeout(resolve,450));
      networkRetry=true;
      r=await controlledRequest(url,method,headers,body,timeout);
    }
    const data=safeJson(r.text)??r.text;
    const diagnostic=diagnose(r.status,data,{method,url});
    return {
      ok:r.status>=200&&r.status<300,
      status:r.status,
      statusText:r.statusText,
      ms:r.ms,
      url,
      explanation:diagnostic.cause,
      diagnostic,
      fhirIssues:summarizeFhir(data),
      request:{method,headers:redactedHeaders(headers),bodyPresent:body!==null},
      responseHeaders:r.headers,
      networkRetry,
      data
    };
  }catch(err){
    const diagnostic=diagnoseNetworkError(err,url);
    return {ok:false,status:0,statusText:'NETWORK_ERROR',outcomeUnknown:isWrite,timeoutMs:timeout,ms:Date.now()-started,url,explanation:diagnostic.cause,diagnostic,fhirIssues:null,request:{method,headers:redactedHeaders(headers),bodyPresent:body!==null},responseHeaders:{},data:null};
  }
}

function staticFile(req,res){
  let p=new URL(req.url,'http://localhost').pathname;
  if(p==='/') p='/index.html';
  p=decodeURIComponent(p);
  const full=path.resolve(PUBLIC,'.'+p);
  if(!(full===PUBLIC||full.startsWith(PUBLIC+path.sep))||!fs.existsSync(full)||fs.statSync(full).isDirectory()) return false;
  const ext=path.extname(full).toLowerCase();
  const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
  res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}); res.end(fs.readFileSync(full)); return true;
}

http.createServer(async(req,res)=>{
  try{
    const u=new URL(req.url,'http://localhost');
    if(req.method==='GET'&&u.pathname==='/api/health') return send(res,200,{ok:true,node:process.version,time:new Date().toISOString(),port:PORT});
    if(req.method==='GET'&&u.pathname==='/api/network-check'){
      const hostname='sandbox.ihcecol.gov.co';
      const started=Date.now();
      try {
        const records=await dns.lookup(hostname,{all:true});
        return send(res,200,{ok:true,hostname,addresses:records.map(r=>({address:r.address,family:r.family})),ms:Date.now()-started,note:'DNS correcto no garantiza que las operaciones IHCE estén disponibles.'});
      }catch(e){return send(res,200,{ok:false,hostname,code:e.code||'DNS_ERROR',message:e.message,ms:Date.now()-started,action:'En Windows ejecuta Resolve-DnsName sandbox.ihcecol.gov.co y revisa VPN, proxy o DNS corporativo.'});}
    }
    if(req.method==='POST'&&u.pathname==='/api/service-monitor'){
      const p=await parseBody(req); const s=sessions.get(p.sessionId); const base='https://sandbox.ihcecol.gov.co/ihce';
      const probe=async(name,url,headers={})=>{const t=Date.now();try{const r=await controlledRequest(url,'GET',headers,null,10000);return {name,status:r.status,ms:r.ms};}catch(e){return {name,status:0,ms:Date.now()-t,code:e.code||'NETWORK_ERROR'};}};
      const checks=await Promise.all([probe('HTTPS Sandbox',base),probe('Microsoft Entra (metadatos)','https://login.microsoftonline.com/'+encodeURIComponent(envDefaults().tenantId)+'/v2.0/.well-known/openid-configuration'),...(s&&s.expiresAt>Date.now()&&s.baseUrl===base?[probe('Gateway / IUM',base+'/CodeSystem/IUM',{'Authorization':'Bearer '+s.accessToken,'Ocp-Apim-Subscription-Key':s.subscriptionKey,'Accept':'application/fhir+json, application/json'})]:[])]);
      return send(res,200,{time:new Date().toISOString(),checks,authenticated:!!(s&&s.expiresAt>Date.now())});
    }
    if(req.method==='GET'&&u.pathname==='/api/config') return send(res,200,{ok:true,defaults:envDefaults()});
    if(req.method==='POST'&&u.pathname==='/api/auth'){
      const p=await parseBody(req); if(p.environment!=='sandbox'||p.baseUrl!=='https://sandbox.ihcecol.gov.co/ihce') return send(res,403,{ok:false,error:'Producción bloqueada en este laboratorio.'}); if((!p.clientSecret||!p.subscriptionKey)&&(p.environment!=='sandbox'||p.baseUrl!=='https://sandbox.ihcecol.gov.co/ihce'||p.tenantId!==envDefaults().tenantId||p.scope!==envDefaults().scope||p.clientId!==envDefaults().clientId)) return send(res,400,{ok:false,error:'Credenciales locales reservadas al perfil Sandbox Medellín.'}); const t=await getToken(p);
      if(!t.ok) return send(res,200,{...t,accessToken:undefined});
      const sessionId=crypto.randomUUID();
      sessions.set(sessionId,{accessToken:t.accessToken,createdAt:Date.now(),expiresAt:Date.now()+(Number(t.expiresIn||3600)*1000),baseUrl:p.baseUrl||envDefaults().baseUrl,subscriptionKey:p.subscriptionKey||process.env.IHCE_SUBSCRIPTION_KEY||'',environment:p.environment||'sandbox'});
      return send(res,200,{ok:true,status:t.status,ms:t.ms,sessionId,expiresIn:t.expiresIn,expiresAt:new Date(Date.now()+Number(t.expiresIn||3600)*1000).toISOString()});
    }
    if(req.method==='POST'&&u.pathname==='/api/logout'){
      const p=await parseBody(req); if(p.sessionId) sessions.delete(p.sessionId); return send(res,200,{ok:true});
    }
    if(req.method==='POST'&&u.pathname==='/api/call') return send(res,200,await ihceCall(await parseBody(req)));
    if(staticFile(req,res)) return;
    return send(res,404,{ok:false,error:'Ruta local no encontrada'});
  }catch(e){
    return send(res,e.status||500,{ok:false,error:e.message,stack:process.env.DEBUG==='1'?e.stack:undefined});
  }
}).listen(PORT,'127.0.0.1',()=>{
  console.log('');
  console.log('IHCE V4.1 - Centro de Diagnostico');
  console.log(`Abrir: http://localhost:${PORT}`);
  console.log('Ctrl+C para detener.');
  console.log('');
});
