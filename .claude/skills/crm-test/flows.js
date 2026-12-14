// Flujos de ventas, stock (PEPS) y clientes. Se evalúa dentro de la página: devuelve [{name,pass,info}].
// Lo usan smoke.js (Playwright) y cualquier otro runner (por ejemplo jsdom).
async function crmFlows(){
  const R=[];const ok=(name,pass,info)=>R.push({name,pass:!!pass,info:info||''});
  const alerts=[];window.alert=m=>alerts.push(String(m));window.confirm=()=>true;
  const $=id=>document.getElementById(id);
  const tecla=(el,k)=>el.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
  const escribir=(id,v)=>{const el=$(id);el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));};
  const scan=cod=>{const el=$('f-scan');el.value=cod;tecla(el,'Enter');};
  const P=id=>DB.productos.find(x=>x.id===id);
  const conCC=n=>(DB.cuentaCorriente[n]||[]).length;
  try{
    // A. Venta por código de barras
    const p1={id:generarId(),nombre:'Pañal Test XG x30',tipo:'Producto',codigo:'7790000000017',precio:9000,costo:6000,stock:10,stockMin:3};
    const p2={id:generarId(),nombre:'Toallitas Test x50',tipo:'Producto',codigo:'7790000000024',precio:2500,costo:1500,stock:4};
    DB.productos.unshift(p1,p2);save();
    openModal('ven');
    scan('7790000000017');scan('7790000000017');scan(' 7790000000024 ');
    const tras=JSON.parse(JSON.stringify(ventaItems));
    ok('A1. El lector agrega el producto y suma cantidad al repetir',tras.length===2&&tras[0].cantidad===2&&tras[0].precioUnit===9000&&tras[1].cantidad===1&&$('f-scan').value==='',JSON.stringify(tras));
    scan('0000999');
    ok('A2. Código desconocido ofrece crear el producto',/No encontré/.test($('scan-msg').textContent)&&/Crear producto/.test($('scan-msg').textContent));
    scan('toallitas test');
    ok('A3. También busca por nombre',ventaItems[1].cantidad===2);
    ok('A4. Total con varios productos',/23\.000/.test($('f-final').value),$('f-final').value);
    escribir('f-cli','');
    $('f-pagada').checked=true;
    saveForm();
    const vA=DB.ventas[0];
    ok('A5. Venta guardada con sus 2 productos y total',vA&&vA.items.length===2&&vA.monto===23000&&vA.cliente===CF&&vA.estado==='Realizada',JSON.stringify(vA&&{items:vA.items,monto:vA.monto,cli:vA.cliente}));
    ok('A6. Descuenta stock de cada producto',p1.stock===8&&p2.stock===2,p1.stock+' / '+p2.stock);
    const cobA=DB.cobranzas.find(c=>c.ventaId===vA.id);
    ok('A7. Consumidor final: cobrada y sin cuenta corriente',cobA&&cobA.estado==='Cobrado'&&!DB.cuentaCorriente[CF]);

    // B. Ticket con detalle
    const tk=ticketComprobante(vA,false);
    ok('B1. El ticket detalla cada producto, cantidad y precio',tk.includes('Pañal Test XG x30')&&tk.includes('Toallitas Test x50')&&/2 x \$ ?9\.000/.test(tk.replace(/&nbsp;| /g,' '))&&/18\.000/.test(tk)&&/5\.000/.test(tk)&&/23\.000/.test(tk));
    ok('B2. El ticket a consumidor final no imprime "Cliente"',!/Cliente:/.test(tk));
    const vieja={id:generarId(),nro:99,cliente:'Legado',producto:'Producto viejo',cantidad:3,precioUnit:100,montoLista:300,descuento:0,monto:300,fecha:'2026-01-01',estado:'Realizada'};
    const tk2=ticketComprobante(vieja,false);
    ok('B3. Ventas viejas (un producto) siguen imprimiendo bien',tk2.includes('Producto viejo')&&/3 x/.test(tk2)&&tk2.includes('Legado'));
    let pdfOk=true;try{if(window.jspdf){const sv=window.jspdf.jsPDF.API.save;window.jspdf.jsPDF.API.save=function(){};generarPDF('ven',0);window.jspdf.jsPDF.API.save=sv;}}catch(e){pdfOk=false;ok('B4. PDF con varios productos',false,e.message);}
    if(pdfOk&&window.jspdf)ok('B4. PDF con varios productos',true);

    // C. Venta a cuenta con cliente nuevo + producto nuevo (flujo estrella)
    const nCob=DB.cobranzas.length;
    openModal('ven');
    escribir('f-cli','Cliente Test Smoke');
    ok('C1. Cliente nuevo pide WhatsApp',$('row-cli-tel').style.display!=='none');
    $('f-cli-tel').value='343 4111222';
    const ps=$('f-producto');ps.value='__nuevo__';ps.dispatchEvent(new Event('change'));
    $('f-prod-nuevo').value='Producto Test Smoke';$('f-prod-precio').value='1000';
    agregarProdNuevoVenta();
    setItemVenta(0,'cantidad','2');
    escribir('f-desc','10');
    $('f-estado').value='Realizada';$('f-fcobro').value='2099-01-15';$('f-pagada').checked=false;
    saveForm();
    const vC=DB.ventas.find(x=>x.cliente==='Cliente Test Smoke'),cC=DB.cobranzas.find(x=>x.cliente==='Cliente Test Smoke');
    ok('C2. Venta a cuenta → cobranza pactada y cuenta corriente',vC&&vC.monto===1800&&cC&&cC.vencimiento==='2099-01-15'&&Number(cC.total)===1800&&cC.estado!=='Cobrado'&&DB.cobranzas.length===nCob+1&&conCC('Cliente Test Smoke')===1,JSON.stringify({v:vC&&vC.monto,c:cC}));
    ok('C3. Crea el cliente con su teléfono y el producto',DB.clientes.some(x=>x.nombre==='Cliente Test Smoke'&&x.tel==='343 4111222')&&DB.productos.some(x=>x.nombre==='Producto Test Smoke'&&x.precio===1000));
    openModal('ven');escribir('f-cli','3434111222');
    ok('C4. Encuentra al cliente por teléfono',/Cliente Test Smoke/.test($('cli-hint').textContent));
    closeModal();
    openModal('ven');scan('7790000000017');escribir('f-cli','');$('f-estado').value='Realizada';$('f-pagada').checked=false;
    const nv=DB.ventas.length;alerts.length=0;saveForm();
    ok('C5. Sin cliente no deja vender a cuenta',DB.ventas.length===nv&&alerts.some(a=>/nombre del cliente/.test(a)));
    closeModal();
    openModal('ven');alerts.length=0;saveForm();
    ok('C6. Pide al menos un producto',alerts.some(a=>/al menos un producto/.test(a)));
    closeModal();

    // D. Editar ventas (nueva y vieja) sin romper stock
    const iA=DB.ventas.indexOf(vA);editModal('ven',iA);
    ok('D1. Al editar, la venta trae sus productos',ventaItems.length===2);
    setItemVenta(0,'cantidad','1');saveForm();
    ok('D2. Editar cantidad devuelve stock',p1.stock===9&&p2.stock===2&&DB.ventas[iA].monto===14000,p1.stock+' '+DB.ventas[iA].monto);
    DB.ventas.push(vieja);const iV=DB.ventas.indexOf(vieja);editModal('ven',iV);
    ok('D3. Una venta vieja abre con su producto',ventaItems.length===1&&ventaItems[0].cantidad===3&&ventaItems[0].precioUnit===100);
    saveForm();ok('D4. Y se guarda igual',DB.ventas[iV].monto===300&&DB.ventas[iV].items.length===1);
    editModal('ven',iA);delItem();
    ok('D5. Borrar la venta devuelve todo el stock',p1.stock===10&&p2.stock===4,p1.stock+' '+p2.stock);

    // E. Ingreso de mercadería y PEPS
    const p3={id:generarId(),nombre:'Bota Test',tipo:'Producto',codigo:'7790000000031',precio:30000,costo:0,stock:0};
    DB.productos.unshift(p3);
    const ingresar=(cant,costo,fecha)=>{openIngreso(DB.productos.indexOf(p3));$('ing-cant').value=cant;$('ing-costo').value=costo;$('ing-fecha').value=fecha;guardarIngreso();};
    ingresar(5,10000,'2026-01-10');ingresar(5,12000,'2026-02-10');
    ok('E1. Ingresos crean lotes y suman stock',p3.stock===10&&p3.lotes.length===2&&p3.costo===12000,JSON.stringify(p3.lotes));
    ok('E2. Valor PEPS del stock',valorStockPEPS(p3)===110000,valorStockPEPS(p3));
    openModal('ven');scan('7790000000031');setItemVenta(0,'cantidad','7');$('f-pagada').checked=true;saveForm();
    const vE=DB.ventas[0],mv=vE.stockMov&&vE.stockMov[0];
    ok('E3. La venta consume primero el lote más viejo',p3.stock===3&&mv&&mv.costo===74000&&p3.lotes.length===1&&p3.lotes[0].resto===3&&p3.lotes[0].costo===12000,JSON.stringify(mv));
    ok('E4. Queda valuado al costo del último lote',valorStockPEPS(p3)===36000);
    editModal('ven',0);delItem();
    ok('E5. Anular la venta repone los lotes originales',p3.stock===10&&p3.lotes.length===2&&p3.lotes[0].resto===5&&p3.lotes[0].costo===10000,JSON.stringify(p3.lotes));
    editModal('prod',DB.productos.indexOf(p3));$('f-stock').value='8';saveForm();
    const p3b=P(p3.id);
    ok('E6. Bajar el stock a mano descuenta de los lotes viejos',Number(p3b.stock)===8&&p3b.lotes.reduce((a,l)=>a+l.resto,0)===8&&p3b.lotes[0].resto===3,JSON.stringify(p3b.lotes));
    const nG=DB.gastos.length;openIngreso(DB.productos.indexOf(p3b));$('ing-cant').value=2;$('ing-costo').value=12500;$('ing-gasto').checked=true;guardarIngreso();
    ok('E7. El ingreso puede registrarse como gasto',DB.gastos.length===nG+1&&DB.gastos[0].monto===25000&&DB.gastos[0].categoria==='Costo de productos');

    // F. Punto de repedido
    const hoy=today(),d=n=>{const x=new Date(hoy+'T00:00:00');x.setDate(x.getDate()-n);return x.toISOString().slice(0,10);};
    for(let k=0;k<10;k++)DB.ventas.push({id:generarId(),cliente:CF,producto:p1.nombre,items:[{prodId:p1.id,producto:p1.nombre,cantidad:3,precioUnit:9000}],cantidad:3,monto:27000,estado:'Realizada',fecha:d(k*2)});
    const sg=sugerirRepedido(p1,7);
    ok('F1. Sugiere punto de repedido según ventas y demora',sg&&sg.pr>=Math.ceil(sg.cd*7)&&sg.cd>1,JSON.stringify(sg));
    editModal('prod',DB.productos.indexOf(p1));escribir('f-demora','7');
    ok('F2. El formulario muestra la sugerencia con botón Usar',/Usar \d+/.test($('repedido-info').textContent));
    $('repedido-info').querySelector('button').click();saveForm();
    const p1b=P(p1.id);
    ok('F3. Guarda punto de repedido y demora',Number(p1b.stockMin)===sg.pr&&p1b.demora==7,p1b.stockMin+' '+p1b.demora);
    renderProductos();$('prod-filter').value='reponer';renderProductos();
    ok('F4. Filtro "Para reponer" lista el producto',document.getElementById('prod-tbody').textContent.includes(p1.nombre));
    $('prod-filter').value='';renderProductos();

    // G. Clientes más rápido
    const nCli=DB.clientes.length;
    openModal('cli');escribir('f-nombre','Rápida Uno');$('f-tel').value='343 5000001';saveForm(true);
    ok('G1. "Guardar y cargar otro" deja el formulario listo',DB.clientes.length===nCli+1&&overlay.classList.contains('open')&&$('f-nombre')&&$('f-nombre').value==='');
    escribir('f-nombre','rápida uno');alerts.length=0;saveForm();
    ok('G2. No deja repetir el nombre',DB.clientes.length===nCli+1&&alerts.length>0);
    closeModal();
    openCargaRapida();
    escribir('rap-txt','María López 3437 123456\nPedro Ruiz, 343-4555666\nAna Díaz\nRápida Uno 3435000001');
    ok('G3. Carga rápida reconoce nombres y teléfonos',/3 clientes nuevos/.test($('rap-prev').textContent)&&/1 ya estaba/.test($('rap-prev').textContent),$('rap-prev').textContent);
    guardarCargaRapida();
    ok('G4. Agrega los nuevos sin duplicar',DB.clientes.length===nCli+4&&DB.clientes.some(c=>c.nombre==='Pedro Ruiz'&&c.tel==='343-4555666')&&DB.clientes.some(c=>c.nombre==='María López'&&c.tel==='3437 123456')&&DB.clientes.some(c=>c.nombre==='Ana Díaz'));

    // H. Ventas repetidas copian los ítems
    const rec={id:generarId(),cliente:'Cliente Test Smoke',producto:'A, B',items:[{prodId:'',producto:'A',cantidad:1,precioUnit:100},{prodId:'',producto:'B',cantidad:2,precioUnit:50}],cantidad:3,montoLista:200,descuento:0,monto:200,estado:'Realizada',fecha:d(40),recurrencia:'Mensual'};
    DB.ventas.push(rec);const nV=DB.ventas.length;procesarRecurrentes();
    const nueva=DB.ventas.find(v=>v!==rec&&v.producto==='A, B');
    ok('H1. Las ventas que se repiten copian todos los productos',DB.ventas.length>nV&&nueva&&nueva.items&&nueva.items.length===2&&nueva.items!==rec.items);
    // N. Aviso de novedades una vez por navegador
    closeModal();localStorage.removeItem(NOV_KEY);mostrarNovedades();
    ok('N1. Muestra las novedades a quien ya usaba el CRM',overlay.classList.contains('open')&&/Novedades/.test(mContent.textContent)&&/código de barras/.test(mContent.textContent));
    closeModal();mostrarNovedades();
    ok('N2. No las vuelve a mostrar',!overlay.classList.contains('open'));
    const guard=JSON.stringify(DB);localStorage.removeItem(NOV_KEY);['clientes','ventas','productos'].forEach(k=>DB[k]=[]);mostrarNovedades();
    ok('N3. A quien recién empieza no se las muestra',!overlay.classList.contains('open')&&localStorage.getItem(NOV_KEY)===NOVEDADES[0].id);
    Object.assign(DB,JSON.parse(guard));
    renderAll();
  }catch(e){ok('Excepción en los flujos',false,e.message+' '+(e.stack||'').split('\n').slice(0,3).join(' | '));}
  return R;
}
