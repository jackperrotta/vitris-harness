import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildSite} from './build/index.ts';

test('Jobber routes preserve authored content and are isolated from native scheduling and ordinary forms',async()=>{
  const outDir=await mkdtemp(join(tmpdir(),'vitris-jobber-site-'));
  const home={path:'/',file:'index.html',title:'Home',body:'<main>Home</main>'};
  const jobber={version:1 as const,apiOrigin:'https://admin.example.test',siteId:'site',installationId:'installed',
    contactPath:'/',routes:{booking:'/estimate',quote:'/quote'}};
  const input={site:{name:'Fixture'},publicOrigin:'https://example.test',theme:{},catalog:{},pages:[home],outDir};
  const quote={path:'/quote',file:'quote.html',title:'Enquiry',body:'<h1>Tell us about your project</h1><div data-vitris-jobber></div>'};
  await buildSite({...input,jobber,pages:[home,quote]});
  const html=await readFile(join(outDir,'quote/index.html'),'utf8');
  assert.match(html,/Tell us about your project/);
  assert.match(html,/"key":"quote"/);
  assert.match(await readFile(join(outDir,'estimate/index.html'),'utf8'),/"key":"booking"/);
  assert.doesNotMatch(await readFile(join(outDir,'index.html'),'utf8'),/jobber/i);
  await assert.rejects(buildSite({...input,pages:[home,quote]}),/paired route/);
  await assert.rejects(buildSite({...input,jobber:{...jobber,routes:{booking:'/same',quote:'/same'}}}),/distinct/);
  await assert.rejects(buildSite({...input,jobber,pages:[home,{...quote,body:'<p>Keep this</p>'}]}),/already exists/);
  await assert.rejects(buildSite({...input,jobber,scheduling:{enabled:true,route:'/estimate',version:1,apiOrigin:jobber.apiOrigin,siteId:'site',installationId:'installed'}}),/already exists/);
  await assert.rejects(buildSite({...input,jobber:{...jobber,contactPath:'/missing'}}),/existing website page/);
});
