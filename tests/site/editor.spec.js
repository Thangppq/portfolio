import { test, expect } from '@playwright/test';
import { owner } from './owner.js';
const shot=(page,name)=>page.screenshot({path:`test-results/site/${name}.png`});
async function openPC(page) {
  await page.goto('/?motion=on');
  await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true');
  await page.locator('#computer-target').click();
  await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
}
async function openEditor(page) {
  await page.locator('#start').click();
  await page.getByRole('button',{name:'Owner login…'}).click();
}
async function logOn(page,password=owner.password) {
  await page.getByLabel('Email').fill(owner.email);await page.getByLabel('Password').fill(password);
  await page.getByRole('button',{name:'Log on'}).click();
}
const status=page=>page.locator('.editor-bar p');
const problems=[];
test.beforeEach(({page})=>{
  problems.length=0;
  page.on('pageerror',error=>problems.push(error.message));
  page.on('console',message=>{if(message.type()==='error'&&!/status of (401|400|409)/.test(message.text()))problems.push(message.text());});
});
test.afterEach(()=>expect(problems).toEqual([]));

test('the owner logs on, edits, adds a project with a picture, and visitors see it',async({page,browser})=>{
  await openPC(page);await openEditor(page);
  const editor=page.getByRole('dialog',{name:'Portfolio editor'});
  await expect(page.getByLabel('Email')).toBeFocused();await page.waitForTimeout(300);await shot(page,'editor-login');
  await page.getByRole('button',{name:'Log on'}).click();await expect(editor.getByRole('alert')).toHaveText('Enter your email.');
  await logOn(page,'not the password');await expect(editor.getByRole('alert')).toHaveText('The email or password is wrong.');
  await expect(page.getByLabel('Password')).toBeFocused();
  await logOn(page);
  await expect(page.getByRole('button',{name:'About me',exact:true}).last()).toBeFocused();
  await expect(status(page)).toHaveText('Everything is published');
  await expect(page.getByRole('button',{name:'Publish',exact:true})).toBeDisabled();
  await shot(page,'editor-about');

  await page.getByLabel('Your name').fill('Fern Tester');
  await page.getByLabel('About me',{exact:true}).last().fill('First paragraph.\n\nSecond <b>paragraph</b>.');
  await page.getByRole('button',{name:'+ New project'}).click();
  await expect(page.getByLabel('Project name')).toBeFocused();
  await page.getByRole('button',{name:'Publish',exact:true}).click();
  await expect(page.getByText('A project name is needed.')).toBeVisible();await expect(page.getByLabel('Project name')).toBeFocused();
  await page.getByLabel('Project name').fill('Moss Radio');
  await page.getByLabel('Short description').fill('Plays rain.');
  await page.getByLabel('Built with').fill('Web Audio, Rust ,, SVG');
  await page.getByLabel('Live link').fill('javascript:alert(1)');
  await page.getByRole('button',{name:'Publish',exact:true}).click();
  await expect(page.getByLabel('Live link')).toHaveAttribute('aria-invalid','true');await shot(page,'editor-error');
  await page.getByLabel('Live link').fill('moss.example.com');
  await page.locator('input[data-upload=picture]').setInputFiles('public/scene/sunlit/desktop-dark.webp');
  await expect(status(page)).toHaveText('Uploaded. Publish to show it to visitors.');
  await expect(page.locator('.editor-upload img')).toHaveJSProperty('naturalWidth',1280);
  await page.getByLabel('Describe the picture').fill('A forest');
  for(let i=0;i<3;i++)await page.getByRole('button',{name:'Move up'}).click();
  await expect(page.getByRole('button',{name:'Move up'})).toBeDisabled();
  await shot(page,'editor-project');
  await page.getByRole('button',{name:'Publish',exact:true}).click();
  await expect(status(page)).toHaveText('Published. Visitors see it now.');
  await page.getByRole('button',{name:'Close Portfolio editor'}).click();await expect(editor).toHaveCount(0);
  await expect(page.locator('#start')).toBeFocused();

  const visitor=await browser.newPage();await openPC(visitor);
  await visitor.getByRole('button',{name:'Open Projects'}).first().click();
  await expect(visitor.locator('.project-file').first()).toContainText('Moss Radio');await visitor.locator('.project-file').first().click();
  await expect(visitor.getByRole('link',{name:/Open project/})).toHaveAttribute('href','https://moss.example.com');
  await expect(visitor.locator('.project-preview')).toHaveJSProperty('naturalWidth',1280);
  await expect(visitor.locator('.project-properties')).toContainText('Web Audio · Rust · SVG');
  await visitor.keyboard.press('Escape');
  await visitor.getByRole('button',{name:'Open About me'}).click();
  await expect(visitor.locator('.notepad')).toContainText('Second <b>paragraph</b>.');
  await expect(visitor).toHaveTitle(/^Fern Tester/);await visitor.close();
});

test('unpublished work survives closing, a lost login, and edits made elsewhere',async({page,context})=>{
  await openPC(page);await openEditor(page);await logOn(page);
  const name=page.getByLabel('Your name'),publish=page.getByRole('button',{name:'Publish',exact:true});
  await name.fill('Draft One');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toBeVisible();await page.waitForTimeout(200);await shot(page,'editor-question');
  await page.keyboard.press('Escape');await expect(page.getByRole('alertdialog')).toHaveCount(0);await expect(name).toHaveValue('Draft One');

  await context.clearCookies();await publish.click();
  await expect(page.getByRole('alert')).toContainText('Your changes are still here');
  await logOn(page);await expect(status(page)).toHaveText('Published. Visitors see it now.');await expect(name).toHaveValue('Draft One');

  const other=await context.newPage();
  await other.goto('/');await other.evaluate(async()=>{const {version,content}=await (await fetch('/api/content')).json();await fetch('/api/content',{method:'PUT',body:JSON.stringify({version,content:{...content,name:'Other Tab'}})});});await other.close();
  await name.fill('Draft Two');await publish.click();
  await page.getByRole('button',{name:'Publish mine instead'}).click();
  await expect(status(page)).toHaveText('Published. Visitors see it now.');await expect(name).toHaveValue('Draft Two');

  await page.locator('[data-part="projects.0"]').click();
  const title=await page.getByLabel('Project name').inputValue();
  await page.getByRole('button',{name:'Delete'}).click();await expect(status(page)).toContainText('Deleted');
  await page.getByRole('button',{name:'Undo'}).click();await expect(page.getByLabel('Project name')).toHaveValue(title);
  await expect(status(page)).toHaveText('Everything is published');
  await page.getByRole('button',{name:'Log off'}).click();await expect(page.getByLabel('Password')).toBeVisible();
  expect(await page.evaluate(async()=>(await (await fetch('/api/session')).json()).signedIn)).toBe(false);
});

test('keyboard focus stays inside the PC and typing does not sway the view',async({page})=>{
  await openPC(page);await openEditor(page);await logOn(page);await expect(page.getByLabel('Your name')).toBeVisible();
  await page.waitForTimeout(900);
  const matrix=()=>page.locator('#desktop').evaluate(node=>node.style.transform),before=await matrix();
  await page.mouse.move(100,100);await page.waitForTimeout(500);await page.mouse.move(1300,800);await page.waitForTimeout(500);
  expect(await matrix()).toBe(before);
  for(let i=0;i<30;i++){await page.keyboard.press('Tab');expect(await page.evaluate(()=>Boolean(document.activeElement.closest('#desktop')))).toBe(true);}
});

test('on a phone the editor fills the display',async({browser})=>{
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true}),page=await context.newPage();
  await openPC(page);await openEditor(page);
  await expect(page.locator('#editor-sheet')).toBeVisible();await page.waitForTimeout(300);await shot(page,'phone-login');
  await logOn(page);await expect(page.getByRole('button',{name:'About me',exact:true}).last()).toBeVisible();await shot(page,'phone-list');
  await page.locator('[data-part="projects.0"]').tap();await expect(page.getByLabel('Project name')).toBeVisible();await shot(page,'phone-project');
  const small=await page.locator('.editor :is(button,input,textarea):visible').evaluateAll(nodes=>nodes.map(node=>[node.textContent.trim()||node.name,node.getBoundingClientRect()]).filter(([,box])=>box.height<44||box.right>391).map(([name,box])=>`${name} ${Math.round(box.height)} ${Math.round(box.right)}`));
  expect(small).toEqual([]);
  await page.getByLabel('Project name').fill('Changed on phone');
  await page.getByRole('button',{name:'← All parts'}).tap();await expect(page.locator('[data-part="projects.0"]')).toContainText('Changed on phone');
  await page.getByRole('button',{name:'Close Portfolio editor'}).tap();await page.waitForTimeout(200);await shot(page,'phone-question');
  await page.getByRole('button',{name:'Discard changes'}).last().tap();
  await expect(page.locator('#editor-sheet')).toHaveCount(0);await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
  await context.close();
});
