const nextVersion=version+1;const saved=await client.query(INSERT INTO monthly_snapshots(month,data,note,source,version,updated_at,updated_by) VALUES($1,$2::jsonb,$3,$4,$5,NOW(),$6) ON CONFLICT(month) DO UPDATE SET data=EXCLUDED.data,note=EXCLUDED.note,source=EXCLUDED.source,version=EXCLUDED.version,updated_at=NOW(),updated_by=EXCLUDED.updated_by RETURNING version,updated_at,[month,JSON.stringify(rows),String(req.body?.note||'').slice(0,2000),String(req.body?.source||'').slice(0,300),nextVersion,req.user.id]);await client.query('INSERT INTO audit_log(month,action,detail,user_id) VALUES($1,$2,$3::jsonb,$4)',[month,'SAVE_MONTH',JSON.stringify({rows:rows.length,version:nextVersion}),req.user.id]);await client.query('COMMIT');res.json({ok:true,month,version:nextVersion,updatedAt:saved.rows.at(0).updated_at,updatedBy:req.user.full_name});}catch(e){await client.query('ROLLBACK');console.error(e);res.status(500).json({error:'No fue posible guardar el período.'});}finally{client.release();}});
app.put('/api/settings',requireAuth,adminOnly,async(req,res)=>{try{const d=req.body||{},y=Number(d.yellowThreshold),r=Number(d.redThreshold),t=Number(d.targetOccupancy);if(!(y>0&&y<r&&r<=100&&t>0&&t<100))return res.status(400).json({error:'Umbrales inválidos.'});const safe={yellowThreshold:y,redThreshold:r,targetOccupancy:t,phone:String(d.phone||'3005946560').replace(/\D/g,'').slice(0,15)};await pool.query('INSERT INTO app_settings(id,data,updated_at,updated_by) VALUES(1,$1::jsonb,NOW(),$2) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data,updated_at=NOW(),updated_by=EXCLUDED.updated_by',[JSON.stringify(safe),req.user.id]);res.json({ok:true,settings:safe});}catch(e){console.error(e);res.status(500).json({error:'No fue posible guardar la configuración.'});}});
app.get('/api/users',requireAuth,adminOnly,async(req,res)=>{const q=await pool.query('SELECT id,username,full_name,role,active,created_at FROM users ORDER BY created_at');res.json({users:q.rows.map(x=>({id:x.id,username:x.username,fullName:x.full_name,role:x.role,active:x.active,createdAt:x.created_at}))});});
app.post('/api/users',requireAuth,adminOnly,async(req,res)=>{try{const username=String(req.body?.username||'').trim().toLowerCase(),fullName=String(req.body?.fullName||'').trim(),password=String(req.body?.password||''),role=req.body?.role;if(!/^[a-z0-9.-]{3,40}$/.test(username))return res.status(400).json({error:'Usuario: 3 a 40 caracteres, letras, números, punto, guion o guion bajo.'});if(!fullName||fullName.length>100)return res.status(400).json({error:'Escribe el nombre completo.'});if(password.length<12)return res.status(400).json({error:'La contraseña debe tener mínimo 12 caracteres.'});if(!['admin','ventas','produccion','logistica','servicio'].includes(role))return res.status(400).json({error:'Perfil no permitido.'});const q=await pool.query('INSERT INTO users(username,full_name,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,username,full_name,role',[username,fullName,makePassword(password),role]);res.status(201).json({user:safeUser(q.rows.at(0))});}catch(e){if(e.code==='23505')return res.status(409).json({error:'Ese nombre de usuario ya existe.'});console.error(e);res.status(500).json({error:'No fue posible crear el usuario.'});}});
// Servicio al Cliente
const serviceManager=(req,res,next)=>['admin','servicio'].includes(req.user?.role)?next():res.status(403).json({error:'Tu perfil tiene acceso de consulta. Para gestionar casos se requiere Servicio al Cliente o Administrador.'});
const caseStatuses=['Pendiente','En revisión','En gestión','Resuelto','Cerrado'];
const casePriorities=['Baja','Media','Alta','Urgente'];
const caseTypes=['Petición','Queja','Reclamo','Sugerencia','Felicitación','Por clasificar'];
const caseChannels=['WhatsApp','Teléfono','Correo electrónico','Presencial','Página web','Otro'];
const caseCategories=['Por clasificar','Daño físico','Variación de tono','Acabado superficial','Medida o geometría','Otro'];
function cleanCaseInput(input,previous={}){
const d={...previous};
const fields={period:7,nombre:120,celular:40,correo:160,tipoPQRSF:30,canalRecepcion:40,referencia:100,pedidoFactura:100,novedad:500,categoria:60,prioridad:20,estado:30,responsable:120,fechaRecepcion:10,descripcionAdicional:1500,solucion:1500,fechaCierre:10};
for(const [k,max] of Object.entries(fields)) if(Object.prototype.hasOwnProperty.call(input,k)){const v=input[k];d[k]=v===null||v===''?null:String(v).trim().slice(0,max);}
if(Object.prototype.hasOwnProperty.call(input,'photos')){
const photos=Array.isArray(input.photos)?input.photos:[];
if(photos.length>4)throw new Error('Cada caso permite máximo 4 fotografías.');
let total=0;
d.photos=photos.map((p)=>{const url=String(p?.dataUrl||'');const name=String(p?.name||'Evidencia').slice(0,120);if(!/^data:image/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url))throw new Error('Una evidencia no tiene un formato de imagen permitido.');total+=url.length;if(url.length>2500000)throw new Error('Cada fotografía debe pesar máximo 2,5 MB después de comprimir.');return {name,dataUrl:url};});
if(total>8000000)throw new Error('El total de evidencias por caso supera el límite permitido.');
}
if(!d.period||!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(d.period))throw new Error('Selecciona un período válido.');
if(!d.nombre)throw new Error('El nombre del cliente es obligatorio.');
if(!d.novedad)throw new Error('Describe la novedad reportada.');
if(d.estado&&!caseStatuses.includes(d.estado))throw new Error('Estado de caso no válido.');
if(d.prioridad&&!casePriorities.includes(d.prioridad))throw new Error('Prioridad no válida.');
if(d.tipoPQRSF&&!caseTypes.includes(d.tipoPQRSF))throw new Error('Tipo PQRSF no válido.');
if(d.canalRecepcion&&!caseChannels.includes(d.canalRecepcion))throw new Error('Canal de recepción no válido.');
if(d.categoria&&!caseCategories.includes(d.categoria))throw new Error('Categoría no válida.');
for(const f of ['fechaRecepcion','fechaCierre'])if(d[f]&& !/^\d{4}-\d{2}-\d{2}$/.test(d[f]))throw new Error('La fecha debe usar formato AAAA-MM-DD.');
d.photos=d.photos||[];d.estado=d.estado||'Pendiente';d.tipoPQRSF=d.tipoPQRSF||'Por clasificar';if(!Object.prototype.hasOwnProperty.call(d,'prioridad'))d.prioridad='Media';d.categoria=d.categoria||'Por clasificar';d.gestiones=Array.isArray(d.gestiones)?d.gestiones:[];
return d;
}
app.get('/api/service-cases',requireAuth,async(req,res)=>{try{const q=await pool.query('SELECT id,period,data,version,created_at,updated_at FROM service_cases ORDER BY period DESC, COALESCE((data->>'sourceRow')::int,999999), created_at DESC');res.json({cases:q.rows.map(x=>({...x.data,id:x.id,period:x.period,version:x.version,createdAt:x.created_at,updatedAt:x.updated_at}))});}catch(e){console.error(e);res.status(500).json({error:'No fue posible consultar las novedades.'});}});
app.post('/api/service-cases',requireAuth,serviceManager,async(req,res)=>{try{const data=cleanCaseInput(req.body||{});const id='CAS-'+Date.now().toString(36).toUpperCase()+'-'+crypto.randomBytes(2).toString('hex').toUpperCase();const now=new Date().toISOString();const note=String(req.body?.gestionNueva||'').trim().slice(0,1500);data.id=id;data.createdBy=req.user.full_name;data.createdAt=now;data.gestiones=[{fecha:now,usuario:req.user.full_name,estado:data.estado,detalle:note||'Registro inicial'}];const q=await pool.query('INSERT INTO service_cases(id,period,data,version,created_by,updated_by) VALUES($1,$2,$3::jsonb,1,$4,$4) RETURNING version,created_at,updated_at',[id,data.period,JSON.stringify(data),req.user.id]);await pool.query('INSERT INTO audit_log(month,action,detail,user_id) VALUES($1,$2,$3::jsonb,$4)',[data.period,'SERVICE_CASE_CREATED',JSON.stringify({caseId:id,type:data.tipoPQRSF,category:data.categoria,status:data.estado}),req.user.id]);res.status(201).json({ok:true,case:{...data,version:1,createdAt:q.rows.at(0).created_at,updatedAt:q.rows.at(0).updated_at}});}catch(e){if(e.code==='23505')return res.status(409).json({error:'El identificador del caso ya existe. Intenta de nuevo.'});res.status(400).json({error:e.message||'No fue posible crear el caso.'});}});
app.put('/api/service-cases/:id',requireAuth,serviceManager,async(req,res)=>{const client=await pool.connect();try{await client.query('BEGIN');const found=await client.query('SELECT period,data,version FROM service_cases WHERE id=$1 FOR UPDATE',[req.params.id]);if(!found.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'No se encontró el caso.'});}const current=found.rows.at(0),expected=Number(req.body?.expectedVersion??current.version);if(expected!==current.version){await client.query('ROLLBACK');return res.status(409).json({error:'Otra persona actualizó este caso. Actualiza la lista antes de volver a guardar.'});}const submitted=req.body?.data||{};const merged=cleanCaseInput(submitted,current.data);merged.id=req.params.id;merged.createdBy=current.data.createdBy||'Importación inicial';merged.updatedBy=req.user.full_name;merged.updatedAt=new Date().toISOString();const note=String(submitted.gestionNueva||'').trim().slice(0,1500);const stateChanged=String(current.data.estado||'')!==String(merged.estado||'');const solutionChanged=String(current.data.solucion||'')!==String(merged.solucion||'');const automaticNote=stateChanged?Cambio de estado: ${current.data.estado||'Sin estado'} → ${merged.estado}:solutionChanged?'Se actualizó el resultado o solución.':'';const detail=note||automaticNote;merged.gestiones=Array.isArray(current.data.gestiones)?current.data.gestiones:[];if(detail)merged.gestiones=[...merged.gestiones,{fecha:merged.updatedAt,usuario:req.user.full_name,estado:merged.estado,detalle:detail}].slice(-100);const version=current.version+1;const saved=await client.query('UPDATE service_cases SET period=$2,data=$3::jsonb,version=$4,updated_at=NOW(),updated_by=$5 WHERE id=$1 RETURNING created_at,updated_at',[req.params.id,merged.period,JSON.stringify(merged),version,req.user.id]);await client.query('INSERT INTO audit_log(month,action,detail,user_id) VALUES($1,$2,$3::jsonb,$4)',[merged.period,'SERVICE_CASE_UPDATED',JSON.stringify({caseId:req.params.id,type:merged.tipoPQRSF,status:merged.estado,hasManagementNote:Boolean(detail)}),req.user.id]);await client.query('COMMIT');res.json({ok:true,case:{...merged,version,createdAt:saved.rows.at(0).created_at,updatedAt:saved.rows.at(0).updated_at}});}catch(e){await client.query('ROLLBACK');console.error(e);res.status(400).json({error:e.message||'No fue posible actualizar el caso.'});}finally{client.release();}});
// Copiloto EURO-SMART AI (Gemini) conectado en vivo a PostgreSQL
app.post('/api/ai-copilot',requireAuth,rateLimit({windowMs:15601000,limit:30,standardHeaders:'draft-7',legacyHeaders:false}),async(req,res)=>{
try{
const apiKey=process.env.GEMINI_API_KEY;
if(!apiKey)return res.status(503).json({error:'Falta configurar GEMINI_API_KEY en Render.'});
const question=String(req.body?.question||'').trim().slice(0,1500);
const month=String(req.body?.month||'').trim();
if(!question)return res.status(400).json({error:'Escribe una pregunta para el copiloto.'});
const [snapQ,casesQ,settingsQ]=await Promise.all([
month?pool.query('SELECT month,data,note FROM monthly_snapshots WHERE month=$1',[month]):pool.query('SELECT month,data,note FROM monthly_snapshots ORDER BY month DESC LIMIT 1'),
pool.query("SELECT id,period,data->>'tipoPQRSF' AS tipo,data->>'categoria' AS categoria,data->>'estado' AS estado,data->>'novedad' AS novedad,data->>'solucion' AS solucion FROM service_cases ORDER BY created_at DESC LIMIT 30"),
pool.query('SELECT data FROM app_settings WHERE id=1')
]);
const snapshot=snapQ.rows.at(0)||{month:'N/D',data:[]};
const settings=settingsQ.rows.at(0)?.data||{yellowThreshold:70,redThreshold:90,targetOccupancy:75};
const rows=Array.isArray(snapshot.data)?snapshot.data:[];
const resumenInventario=rows.map(r=>{
const stockProy=Number(r.inventario||0)+Number(r.produccion||0)-Number(r.pronostico||0);
const ocup=r.capacidad>0?Math.round((stockProy/r.capacidad)*100):0;
const desv=r.ventasReales!==null&&r.ventasReales!==undefined?Number(r.ventasReales)-Number(r.pronostico||0):null;
return ${r.producto}: inv=${r.inventario}, prod=${r.produccion}, pron=${r.pronostico}, stockProy=${stockProy}, cap=${r.capacidad}, ocup=${ocup}%, ventasReales=${r.ventasReales??'pendiente'}, desv=${desv??'N/D'};
}).join('\n');
const systemPrompt=`Eres EURO-SMART AI (impulsado por Gemini), el copiloto inteligente co-creado junto al equipo de Logística de Eurocerámica en Guarne, Antioquia.
Tu misión es ayudar a analizar la ocupación del CEDI, desviaciones de ventas vs pronóstico y gestión de PQRSF con datos reales y acciones concretas.
Usa un tono cercano, claro, profesional y directo en español de Colombia.
Reglas CEDI: Amarillo >= ${settings.yellowThreshold}%, Rojo >= ${settings.redThreshold}%, Meta global < ${settings.targetOccupancy}%.
Período activo (${snapshot.month}):
${resumenInventario}
Últimas PQRSF registradas:
${JSON.stringify(casesQ.rows)}`;
const response=await fetch(https://googleapis.com{encodeURIComponent(apiKey)},{
method:'POST',
headers:{'Content-Type':'application/json'},
body:JSON.stringify({
systemInstruction:{parts:[{text:systemPrompt}]},
contents:[{role:'user',parts:[{text:question}]}]
})
});
const data=await response.json();
if(!response.ok)return res.status(response.status).json({error:data.error?.message||'Error consultando Gemini.'});
const reply=data.candidates?.at(0)?.content?.parts?.at(0)?.text||'No se generó respuesta.';
res.json({ok:true,reply,month:snapshot.month});
}catch(e){
console.error(e);
res.status(500).json({error:'No fue posible procesar la consulta con EURO-SMART AI.'});
}
});
// WhatsApp Cloud API
// Copiloto EURO-SMART AI (Gemini) conectado en vivo a PostgreSQL
app.post('/api/ai-copilot',requireAuth,rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:'draft-7',legacyHeaders:false}),async(req,res)=>{
  try{
    const apiKey=process.env.GEMINI_API_KEY;
    if(!apiKey)return res.status(503).json({error:'Falta configurar GEMINI_API_KEY en Render.'});
    const question=String(req.body?.question||'').trim().slice(0,1500);
    const month=String(req.body?.month||'').trim();
    if(!question)return res.status(400).json({error:'Escribe una pregunta para el copiloto.'});

    const [snapQ,casesQ,settingsQ]=await Promise.all([
      month?pool.query('SELECT month,data,note FROM monthly_snapshots WHERE month=$1',[month]):pool.query('SELECT month,data,note FROM monthly_snapshots ORDER BY month DESC LIMIT 1'),
      pool.query("SELECT id,period,data->>'tipoPQRSF' AS tipo,data->>'categoria' AS categoria,data->>'estado' AS estado,data->>'novedad' AS novedad,data->>'solucion' AS solucion FROM service_cases ORDER BY created_at DESC LIMIT 30"),
      pool.query('SELECT data FROM app_settings WHERE id=1')
    ]);

    const snapshot=snapQ.rows.at(0)||{month:'N/D',data:[]};
    const settings=settingsQ.rows.at(0)?.data||{yellowThreshold:70,redThreshold:90,targetOccupancy:75};
    const rows=Array.isArray(snapshot.data)?snapshot.data:[];

    const resumenInventario=rows.map(r=>{
      const stockProy=Number(r.inventario||0)+Number(r.produccion||0)-Number(r.pronostico||0);
      const ocup=r.capacidad>0?Math.round((stockProy/r.capacidad)*100):0;
      const desv=r.ventasReales!==null&&r.ventasReales!==undefined?Number(r.ventasReales)-Number(r.pronostico||0):null;
      return `${r.producto}: inv=${r.inventario}, prod=${r.produccion}, pron=${r.pronostico}, stockProy=${stockProy}, cap=${r.capacidad}, ocup=${ocup}%, ventasReales=${r.ventasReales??'pendiente'}, desv=${desv??'N/D'}`;
    }).join('\n');

    const systemPrompt=`Eres EURO-SMART AI (impulsado por Gemini), el copiloto inteligente co-creado junto al equipo de Logística de Eurocerámica en Guarne, Antioquia.
Tu misión es ayudar a analizar la ocupación del CEDI, desviaciones de ventas vs pronóstico y gestión de PQRSF con datos reales y acciones concretas.
Usa un tono cercano, claro, profesional y directo en español de Colombia.
Reglas CEDI: Amarillo >= ${settings.yellowThreshold}%, Rojo >= ${settings.redThreshold}%, Meta global < ${settings.targetOccupancy}%.
Período activo (${snapshot.month}):
${resumenInventario}

Últimas PQRSF registradas:
${JSON.stringify(casesQ.rows)}`;

    const response=await fetch(`https://googleapis.com{encodeURIComponent(apiKey)}`,{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        systemInstruction:{parts:[{text:systemPrompt}]},
        contents:[{role:'user',parts:[{text:question}]}]
      })
    });

    const data=await response.json();
    if(!response.ok)return res.status(response.status).json({error:data.error?.message||'Error consultando Gemini.'});
    const reply=data.candidates?.at(0)?.content?.parts?.at(0)?.text||'No se generó respuesta.';
    res.json({ok:true,reply,month:snapshot.month});
  }catch(e){
    console.error(e);
    res.status(500).json({error:'No fue posible procesar la consulta con EURO-SMART AI.'});
  }
});
