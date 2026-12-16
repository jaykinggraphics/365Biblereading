(function (global) {
  const DW = (global.DW = global.DW || {});
  DW.Pages = DW.Pages || {};
  DW.Pages.DashboardImagePage = {
    mount: function (container, ctx) {
      let alive=true, selectedFile=null, publishedUrl='', previewUrl='', blobUrl=null, busy=false;
      let meta={x:50,y:50,scale:1};
      const DEFAULT_IMAGE='https://images.unsplash.com/photo-1504052434569-70ad5836ab65?w=1920&auto=format&fit=crop&q=85';
      const clamp=(v,min,max,fallback)=>{const n=Number(v);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;};
      function normalizeMeta(raw){
        try{const v=typeof raw==='string'?JSON.parse(raw):raw;return{x:Math.round(clamp(v&&v.x,0,100,50)),y:Math.round(clamp(v&&v.y,0,100,50)),scale:Math.round(clamp(v&&v.scale,1,2,1)*100)/100};}
        catch{return{x:50,y:50,scale:1};}
      }
      function revokePreview(){if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null;}}
      function status(message){const el=document.getElementById('dw-dh-status');if(el)el.textContent=message;}
      function applyTransform(){
        const img=document.getElementById('dw-dh-preview'),dot=document.getElementById('dw-dh-focal-dot');
        const x=document.getElementById('dw-dh-val-x'),y=document.getElementById('dw-dh-val-y'),z=document.getElementById('dw-dh-val-scale');
        const xi=document.getElementById('dw-dh-in-x'),yi=document.getElementById('dw-dh-in-y'),zi=document.getElementById('dw-dh-in-scale');
        if(img){img.style.objectPosition=meta.x+'% '+meta.y+'%';img.style.transformOrigin=meta.x+'% '+meta.y+'%';img.style.transform=meta.scale>1?'scale('+meta.scale+')':'';}
        if(dot){dot.style.left=meta.x+'%';dot.style.top=meta.y+'%';}
        if(x)x.textContent=meta.x+'%';if(y)y.textContent=meta.y+'%';if(z)z.textContent=Math.round(meta.scale*100)+'%';
        if(xi&&document.activeElement!==xi)xi.value=meta.x;if(yi&&document.activeElement!==yi)yi.value=meta.y;if(zi&&document.activeElement!==zi)zi.value=meta.scale;
      }
      function update(){
        const img=document.getElementById('dw-dh-preview'),publish=document.getElementById('dw-dh-publish'),reset=document.getElementById('dw-dh-reset');
        if(img&&img.getAttribute('src')!==previewUrl)img.setAttribute('src',previewUrl);
        if(publish){publish.disabled=busy;publish.innerHTML=`${DW.icon('upload','h-4 w-4')}<span>${busy?'Publishing…':'Publish dashboard image'}</span>`;}
        if(reset)reset.disabled=busy||(!publishedUrl&&!selectedFile);
        applyTransform();DW.renderIcons();
      }
      async function load(){
        try{
          const {data,error}=await DW.sb.from('daily_word_site_settings').select('setting_key,setting_value').in('setting_key',['dashboard_hero_image_url','dashboard_hero_image_meta']);
          if(error)throw error;if(!alive)return;
          const values=new Map((data||[]).map(row=>[row.setting_key,row.setting_value]));
          publishedUrl=String(values.get('dashboard_hero_image_url')||'').trim();meta=normalizeMeta(values.get('dashboard_hero_image_meta'));
          previewUrl=publishedUrl||DEFAULT_IMAGE;
          status(publishedUrl?'Current published dashboard image.':'No custom image published; the default image is in use.');update();
        }catch(err){status('Could not load dashboard image settings: '+(err.message||'Error'));}
      }
      container.innerHTML=`
        <section class="max-w-3xl rounded-2xl border border-[#EAE0D8] bg-white p-5 dark:border-[#262932] dark:bg-[#16181D] sm:p-6">
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1E7DF] pb-5 dark:border-[#23262F]">
            <div><h2 class="font-display text-lg font-bold text-[#542407] dark:text-[#F4F5F7]">Dashboard hero image</h2>
            <p class="mt-1 text-sm text-[#756358] dark:text-[#9CA3AF]">Replace the dashboard background photo and adjust its focal point and zoom. The brown overlay and dashboard layout remain unchanged.</p></div>
          </div>
          <div class="mt-5 space-y-5">
            <div id="dw-dh-frame" title="Drag or click to set the focal point" class="relative cursor-crosshair select-none overflow-hidden rounded-2xl border border-[#EFE5DD] bg-[#FAF6F3] p-3 dark:border-[#262932] dark:bg-[#101115]">
              <div class="relative aspect-video overflow-hidden rounded-xl bg-[#71340f]">
                <img id="dw-dh-preview" src="${DW.escapeHtml(previewUrl)}" alt="Dashboard hero image preview" draggable="false" class="h-full w-full object-cover transition-transform duration-100" />
                <div class="pointer-events-none absolute inset-0" style="background:linear-gradient(90deg,rgba(83,35,8,.94),rgba(65,28,8,.72) 55%,rgba(35,15,7,.52))"></div>
                <div class="pointer-events-none absolute inset-0 flex items-center p-5 sm:p-8"><div class="max-w-[70%] text-white">
                  <span class="text-[9px] font-extrabold tracking-[1.3px] text-[#f5e7d2]">YOUR DAILY ENCOUNTER</span>
                  <div class="mt-2 font-display text-lg font-extrabold leading-tight sm:text-2xl">Grow deeper in the Word.</div>
                  <p class="mt-2 hidden max-w-xs text-xs leading-relaxed text-[#f5e7d2] sm:block">Today's reading is waiting for you. Take a moment, be still, and let Scripture speak.</p>
                </div></div>
                <span id="dw-dh-focal-dot" aria-hidden="true" class="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#8B3A0E]/80 shadow-md ring-2 ring-black/25 dark:bg-[#EA6A2C]/85"></span>
              </div>
            </div>
            <div class="grid grid-cols-1 gap-4 rounded-xl border border-[#EFE5DD] bg-[#FAF6F3] p-4 dark:border-[#262932] dark:bg-[#101115] sm:grid-cols-3">
              <label class="space-y-1"><div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]"><span>Focal X</span><span id="dw-dh-val-x" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">50%</span></div><input id="dw-dh-in-x" type="range" min="0" max="100" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" /></label>
              <label class="space-y-1"><div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]"><span>Focal Y</span><span id="dw-dh-val-y" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">50%</span></div><input id="dw-dh-in-y" type="range" min="0" max="100" step="1" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" /></label>
              <label class="space-y-1"><div class="flex items-center justify-between text-xs font-semibold text-[#23150E] dark:text-[#F4F5F7]"><span>Zoom</span><span id="dw-dh-val-scale" class="tabular-nums text-[#8B3A0E] dark:text-[#FB923C]">100%</span></div><input id="dw-dh-in-scale" type="range" min="1" max="2" step="0.02" class="w-full accent-[#8B3A0E] dark:accent-[#EA6A2C]" /></label>
            </div>
            <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <label class="block flex-1 space-y-1.5"><span class="flex items-center gap-1.5 text-xs font-semibold text-[#23150E] dark:text-[#E5E7EB]">${DW.icon('image','h-3.5 w-3.5 text-[#8B3A0E] dark:text-[#FB923C]')}<span>Select image (JPG, PNG or WEBP, up to 8 MB)</span></span>
              <input type="file" id="dw-dh-file" accept="image/jpeg,image/png,image/webp" class="block w-full cursor-pointer rounded-xl border border-[#E7DCD4] bg-[#FAF6F3] px-3 py-2 text-xs text-[#23150E] file:mr-3 file:rounded-lg file:border-0 file:bg-[#8B3A0E] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#702D09] dark:border-[#2F333E] dark:bg-[#101115] dark:text-[#F4F5F7] dark:file:bg-[#EA6A2C]" /></label>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" id="dw-dh-reset-crop" class="inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-[#E7DCD4] bg-white px-3.5 text-xs font-semibold text-[#23150E] hover:bg-[#FAF6F3] dark:border-[#2F333E] dark:bg-[#1F2229] dark:text-[#F4F5F7] dark:hover:bg-[#282C36]">Reset framing</button>
                <button type="button" id="dw-dh-reset" class="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2] disabled:opacity-45 dark:border-[#EF4444]/30 dark:bg-[#EF4444]/12 dark:text-[#FCA5A5]">${DW.icon('rotate-ccw','h-3.5 w-3.5')}<span>Use default</span></button>
                <button type="button" id="dw-dh-publish" class="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8B3A0E] px-5 text-sm font-semibold text-white hover:bg-[#702D09] disabled:opacity-50 dark:bg-[#EA6A2C] dark:hover:bg-[#F27B40]">${DW.icon('upload','h-4 w-4')}<span>Publish dashboard image</span></button>
              </div>
            </div>
            <p id="dw-dh-status" role="status" class="text-xs text-[#756358] dark:text-[#9CA3AF]">Loading current dashboard image…</p>
          </div>
        </section>`;
      DW.renderIcons();
      const fileInput=document.getElementById('dw-dh-file'),frame=document.getElementById('dw-dh-frame'),img=document.getElementById('dw-dh-preview');
      function focalFromPointer(e){const rect=img.getBoundingClientRect();if(!rect.width||!rect.height)return;meta.x=Math.round(clamp((e.clientX-rect.left)/rect.width*100,0,100,50));meta.y=Math.round(clamp((e.clientY-rect.top)/rect.height*100,0,100,50));applyTransform();}
      if(frame){
        let dragging=false;
        frame.addEventListener('pointerdown',e=>{dragging=true;focalFromPointer(e);});
        window.addEventListener('pointermove',e=>{if(dragging&&alive)focalFromPointer(e);});
        window.addEventListener('pointerup',()=>{dragging=false;});
      }
      document.getElementById('dw-dh-in-x').addEventListener('input',e=>{meta.x=Math.round(clamp(e.target.value,0,100,50));applyTransform();});
      document.getElementById('dw-dh-in-y').addEventListener('input',e=>{meta.y=Math.round(clamp(e.target.value,0,100,50));applyTransform();});
      document.getElementById('dw-dh-in-scale').addEventListener('input',e=>{meta.scale=Math.round(clamp(e.target.value,1,2,1)*100)/100;applyTransform();});
      document.getElementById('dw-dh-reset-crop').addEventListener('click',()=>{meta={x:50,y:50,scale:1};applyTransform();});
      fileInput.addEventListener('change',e=>{
        const file=e.target.files&&e.target.files[0];if(!file)return;
        if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024){selectedFile=null;e.target.value='';status('Choose a JPG, PNG or WEBP image no larger than 8 MB.');return;}
        revokePreview();blobUrl=URL.createObjectURL(file);selectedFile=file;previewUrl=blobUrl;status('Image selected. Adjust its framing, then publish.');update();
      });
      document.getElementById('dw-dh-publish').addEventListener('click',()=>{
        if(!selectedFile&&!publishedUrl){ctx.onNotice('Choose an image first.',true);return;}
        ctx.onAskConfirm({
          title:'Change dashboard image?',
          message:'Are you sure you want to publish these dashboard image changes?',
          tone:'primary',acceptLabel:'Yes',cancelLabel:'No',
          onConfirm:async function(){
            busy=true;update();
            try{
              let targetUrl=publishedUrl;
              if(selectedFile){
                const safe=selectedFile.name.toLowerCase().replace(/[^a-z0-9.-]+/g,'-'),path=`dashboard/${Date.now()}-${safe}`;
                const {error:uploadError}=await DW.sb.storage.from('daily-word-site-assets').upload(path,selectedFile,{cacheControl:'3600',contentType:selectedFile.type,upsert:false});
                if(uploadError)throw uploadError;
                const {data:publicData}=DW.sb.storage.from('daily-word-site-assets').getPublicUrl(path);targetUrl=publicData.publicUrl;
              }
              const now=new Date().toISOString();
              const metaPayload=JSON.stringify({x:meta.x,y:meta.y,scale:meta.scale,objectPosition:meta.x+'% '+meta.y+'%'});
              const {error:saveError}=await DW.sb.from('daily_word_site_settings').upsert([
                {setting_key:'dashboard_hero_image_url',setting_value:targetUrl,updated_by:ctx.adminUserId,updated_at:now},
                {setting_key:'dashboard_hero_image_meta',setting_value:metaPayload,updated_by:ctx.adminUserId,updated_at:now}
              ],{onConflict:'setting_key'});
              if(saveError)throw saveError;
              revokePreview();publishedUrl=targetUrl;previewUrl=targetUrl;selectedFile=null;fileInput.value='';
              status('Published successfully. Refresh the dashboard to see the updated image and framing.');
              ctx.onAskConfirm({title:'Dashboard image updated',message:'You have successfully changed the dashboard image.',tone:'success',hideCancel:true,acceptLabel:'OK',onConfirm:async function(){}});
            }catch(err){status('Could not publish dashboard image: '+(err.message||'Error'));ctx.onNotice('Dashboard image could not be published: '+(err.message||'Error'),true);}
            finally{busy=false;update();}
          }
        });
      });
      document.getElementById('dw-dh-reset').addEventListener('click',()=>{
        ctx.onAskConfirm({title:'Reset dashboard image?',message:'Are you sure you want to restore the default dashboard image?',tone:'primary',acceptLabel:'Yes',cancelLabel:'No',onConfirm:async function(){
          busy=true;update();
          try{
            const {error}=await DW.sb.from('daily_word_site_settings').delete().in('setting_key',['dashboard_hero_image_url','dashboard_hero_image_meta']);if(error)throw error;
            publishedUrl='';selectedFile=null;revokePreview();previewUrl=DEFAULT_IMAGE;meta={x:50,y:50,scale:1};fileInput.value='';
            status('Dashboard image reset to the default image.');ctx.onNotice('Dashboard image reset to default.');
          }catch(err){ctx.onNotice('Could not reset dashboard image: '+(err.message||'Error'),true);}
          finally{busy=false;update();}
        }});
      });
      load();
      return{unmount:function(){alive=false;revokePreview();}};
    }
  };
})(window);
