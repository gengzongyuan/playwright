/**
 * Copyright (c) Microsoft Corporation.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { test, expect } from './fixtures';

test('alert dialog', async ({ client, server }) => {
  server.setContent('/', `<title>Title</title><button onclick="alert('Alert')">Button</button>`, 'text/html');
  expect(await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  })).toHaveResponse({
    snapshot: expect.stringContaining(`- button "Button" [ref=e2]`),
  });

  expect(await client.callTool({
    name: 'browser_click',
    arguments: {
      element: 'Button',
      target: 'e2',
    },
  })).toHaveResponse({
    code: `await page.getByRole('button', { name: 'Button' }).click();`,
    modalState: `- ["alert" dialog with message "Alert"]: can be handled by browser_handle_dialog`,
  });

  expect(await client.callTool({
    name: 'browser_click',
    arguments: {
      element: 'Button',
      target: 'e2',
    },
  })).toHaveResponse({
    code: undefined,
    modalState: `- ["alert" dialog with message "Alert"]: can be handled by browser_handle_dialog`,
  });

  expect(await client.callTool({
    name: 'browser_handle_dialog',
    arguments: {
      accept: true,
    },
  })).toHaveResponse({
    modalState: undefined,
    page: expect.stringContaining(`- Page Title: Title`),
  });
});

test('two alert dialogs', async ({ client, server }) => {
  server.setContent('/', `
    <title>Title</title>
    <body>
      <button onclick="alert('Alert 1');alert('Alert 2');">Button</button>
    </body>
  `, 'text/html');

  expect(await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  })).toHaveResponse({
    snapshot: expect.stringContaining(`- button "Button" [ref=e2]`),
  });

  expect(await client.callTool({
    name: 'browser_click',
    arguments: {
      element: 'Button',
      target: 'e2',
    },
  })).toHaveResponse({
    code: `await page.getByRole('button', { name: 'Button' }).click();`,
    modalState: expect.stringContaining(`- ["alert" dialog with message "Alert 1"]: can be handled by browser_handle_dialog`),
  });

  const result = await client.callTool({
    name: 'browser_handle_dialog',
    arguments: {
      accept: true,
    },
  });

  expect(result).toHaveResponse({
    modalState: expect.stringContaining(`- ["alert" dialog with message "Alert 2"]: can be handled by browser_handle_dialog`),
  });

  const result2 = await client.callTool({
    name: 'browser_handle_dialog',
    arguments: {
      accept: true,
    },
  });

  expect(result2).not.toHaveResponse({
    modalState: expect.stringContaining(`- ["alert" dialog with message "Alert 2"]: can be handled by browser_handle_dialog`),
  });
});

test('confirm dialog (true)', async ({ client, server }) => {
  server.setContent('/', `
    <title>Title</title>
    <body>
      <button onclick="document.body.textContent = confirm('Confirm')">Button</button>
    </body>
  `, 'text/html');

  expect(await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  })).toHaveResponse({
    snapshot: expect.stringContaining(`- button "Button" [ref=e2]`),
  });

  expect(await client.callTool({
    name: 'browser_click',
    arguments: {
      element: 'Button',
      target: 'e2',
    },
  })).toHaveResponse({
    modalState: expect.stringContaining(`- ["confirm" dialog with message "Confirm"]: can be handled by browser_handle_dialog`),
  });

  expect(await client.callTool({
    name: 'browser_handle_dialog',
    arguments: {
      accept: true,
    },
  })).toHaveResponse({
    modalState: undefined,
  });
});

test('confirm dialog (false)', async ({ client, server }) => {
  server.setContent('/', `
    <title>Title</title>
    <body>
      <button onclick="document.body.textContent = confirm('Confirm')">Button</button>
    </body>
  `, 'text/html');

  expect(await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  })).toHaveResponse({
    snapshot: expect.stringContaining(`- button "Button" [ref=e2]`),
  });

  expect(await client.callTool({
    name: 'browser_click',
    arguments: {
      element: 'Button',
      target: 'e2',
    },
  })).toHaveResponse({
    modalState: expect.stringContaining(`- ["confirm" dialog with message "Confirm"]: can be handled by browser_handle_dialog`),
  });

  expect(await client.callTool({
    name: 'browser_handle_dialog',
    arguments: {
      accept: false,
    },
  })).toHaveResponse({
    modalState: undefined,
  });
});

test('prompt dialog', async ({ client, server }) => {
  server.setContent('/', `
    <title>Title</title>
    <body>
      <button onclick="document.body.textContent = prompt('Prompt')">Button</button>
    </body>
  `, 'text/html');

  expect(await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  })).toHaveResponse({
    snapshot: expect.stringContaining(`- button "Button" [ref=e2]`),
  });

  expect(await client.callTool({
    name: 'browser_click',
    arguments: {
      element: 'Button',
      target: 'e2',
    },
  })).toHaveResponse({
    modalState: expect.stringContaining(`- ["prompt" dialog with message "Prompt"]: can be handled by browser_handle_dialog`),
  });

  const result = await client.callTool({
    name: 'browser_handle_dialog',
    arguments: {
      accept: true,
      promptText: 'Answer',
    },
  });

  expect(result).toHaveResponse({
    modalState: undefined,
  });
});

test('dialog closed out of band', {
  annotation: { type: 'issue', description: 'https://github.com/microsoft/playwright/issues/41837' },
}, async ({ cdpServer, startClient, server }) => {
  server.setContent('/', `<title>Title</title><button onclick="alert('Alert')">Button</button>`, 'text/html');

  const browserContext = await cdpServer.start();
  const [page] = browserContext.pages();
  // Subscribe to the dialog event to prevent this connection from auto-dismissing dialogs.
  page.on('dialog', () => {});
  // Establish the CDP session up front: creating one while a dialog is blocking the page hangs.
  const cdpSession = await browserContext.newCDPSession(page);
  await cdpSession.send('Page.enable');

  const { client } = await startClient({ args: [`--cdp-endpoint=${cdpServer.endpoint}`] });

  expect(await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  })).toHaveResponse({
    snapshot: expect.stringContaining(`- button "Button" [ref=e2]`),
  });

  expect(await client.callTool({
    name: 'browser_click',
    arguments: {
      element: 'Button',
      target: 'e2',
    },
  })).toHaveResponse({
    modalState: `- ["alert" dialog with message "Alert"]: can be handled by browser_handle_dialog`,
  });

  // Close the dialog through CDP as a side-channel, similar to the user closing it in the headed browser.
  const closedPromise = page.waitForEvent('dialogclosed');
  await cdpSession.send('Page.handleJavaScriptDialog', { accept: true });
  await closedPromise;

  await expect.poll(() => client.callTool({
    name: 'browser_snapshot',
  })).toHaveResponse({
    modalState: undefined,
    inlineSnapshot: expect.stringContaining(`- button "Button"`),
  });
});

test('alert dialog w/ race', async ({ client, server }) => {
  server.setContent('/', `<title>Title</title><button onclick="setTimeout(() => alert('Alert'), 100)">Button</button>`, 'text/html');
  expect(await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  })).toHaveResponse({
    snapshot: expect.stringContaining(`- button "Button" [ref=e2]`),
  });

  expect(await client.callTool({
    name: 'browser_click',
    arguments: {
      element: 'Button',
      target: 'e2',
    },
  })).toHaveResponse({
    code: `await page.getByRole('button', { name: 'Button' }).click();`,
    modalState: expect.stringContaining(`- ["alert" dialog with message "Alert"]: can be handled by browser_handle_dialog`),
  });

  const result = await client.callTool({
    name: 'browser_handle_dialog',
    arguments: {
      accept: true,
    },
  });

  expect(result).toHaveResponse({
    modalState: undefined,
    page: expect.stringContaining(`- Page URL: ${server.PREFIX}/
- Page Title: Title`),
  });
});

test('alert dialog during navigation', async ({ client, server }) => {
  server.setContent('/', `<title>Title</title><script>alert('Alert')</script><button>Button</button>`, 'text/html');
  expect(await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  })).toHaveResponse({
    modalState: expect.stringContaining(`- ["alert" dialog with message "Alert"]: can be handled by browser_handle_dialog`),
  });

  expect(await client.callTool({
    name: 'browser_handle_dialog',
    arguments: { accept: true },
  })).toHaveResponse({
    modalState: undefined,
    page: expect.stringContaining(`- Page URL: ${server.PREFIX}/
- Page Title: Title`),
  });

  expect(await client.callTool({
    name: 'browser_snapshot',
    arguments: {},
  })).toHaveResponse({
    inlineSnapshot: expect.stringContaining(`- button "Button"`),
  });
});

test('dialog during navigate back', async ({ client, server }) => {
  server.setContent('/page1', `<title>Page 1</title><button>Button 1</button>`, 'text/html');
  server.setContent('/page2', `<title>Page 2</title><button id="btn">Click me</button><script>
    window.addEventListener('beforeunload', (e) => {
      e.preventDefault();
      e.returnValue = '';
    });
  </script>`, 'text/html');

  await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX + '/page1' },
  });

  await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX + '/page2' },
  });

  // User interaction is required for beforeunload to trigger
  await client.callTool({
    name: 'browser_click',
    arguments: { element: 'Click me', target: 'e2' },
  });

  expect(await client.callTool({
    name: 'browser_navigate_back',
    arguments: {},
  })).toHaveResponse({
    modalState: expect.stringMatching(/- \["beforeunload" dialog.*\]: can be handled by browser_handle_dialog/),
  });

  await client.callTool({
    name: 'browser_handle_dialog',
    arguments: { accept: true },
  });

  expect(await client.callTool({
    name: 'browser_snapshot',
    arguments: {},
  })).toHaveResponse({
    inlineSnapshot: expect.stringContaining(`- button "Button 1"`),
  });
});

test('dialog during select_option', async ({ client, server }) => {
  server.setContent('/', `
    <title>Title</title>
    <select aria-label="Role" onchange="alert('Selected ' + this.value)">
      <option value="viewer">Viewer</option>
      <option value="admin">Admin</option>
    </select>
  `, 'text/html');

  expect(await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  })).toHaveResponse({
    snapshot: expect.stringContaining(`- combobox "Role" [ref=e2]`),
  });

  expect(await client.callTool({
    name: 'browser_select_option',
    arguments: {
      element: 'Role',
      target: 'e2',
      values: ['admin'],
    },
  })).toHaveResponse({
    isError: undefined,
    modalState: `- ["alert" dialog with message "Selected admin"]: can be handled by browser_handle_dialog`,
  });

  expect(await client.callTool({
    name: 'browser_handle_dialog',
    arguments: { accept: true },
  })).toHaveResponse({
    modalState: undefined,
  });

  expect(await client.callTool({
    name: 'browser_snapshot',
    arguments: {},
  })).toHaveResponse({
    inlineSnapshot: expect.stringContaining(`option "Admin" [selected]`),
  });
});

test('dialog during type without submit', async ({ client, server }) => {
  server.setContent('/', `<title>Title</title><input aria-label="Query" oninput="alert('Typed ' + this.value)">`, 'text/html');

  expect(await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  })).toHaveResponse({
    snapshot: expect.stringContaining(`- textbox "Query" [ref=e2]`),
  });

  expect(await client.callTool({
    name: 'browser_type',
    arguments: {
      element: 'Query',
      target: 'e2',
      text: 'hello',
    },
  })).toHaveResponse({
    isError: undefined,
    modalState: `- ["alert" dialog with message "Typed hello"]: can be handled by browser_handle_dialog`,
  });

  expect(await client.callTool({
    name: 'browser_handle_dialog',
    arguments: { accept: true },
  })).toHaveResponse({
    modalState: undefined,
  });
});

test('dialog during fill_form', async ({ client, server }) => {
  server.setContent('/', `
    <title>Title</title>
    <input aria-label="Name" type="text">
    <input aria-label="Confirm" type="checkbox" onchange="alert('Checked ' + this.checked)">
    <input aria-label="Email" type="email">
  `, 'text/html');

  await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  });

  expect(await client.callTool({
    name: 'browser_fill_form',
    arguments: {
      fields: [
        { name: 'Name', type: 'textbox', target: 'e2', value: 'Alice' },
        { name: 'Confirm', type: 'checkbox', target: 'e3', value: 'true' },
        { name: 'Email', type: 'textbox', target: 'e4', value: 'alice@example.com' },
      ],
    },
  })).toHaveResponse({
    isError: undefined,
    code: `await page.getByRole('textbox', { name: 'Name' }).fill('Alice');
await page.getByRole('checkbox', { name: 'Confirm' }).check();`,
    modalState: `- ["alert" dialog with message "Checked true"]: can be handled by browser_handle_dialog`,
  });

  expect(await client.callTool({
    name: 'browser_handle_dialog',
    arguments: { accept: true },
  })).toHaveResponse({
    modalState: undefined,
  });
});

test('dialog during hover and press_key', async ({ client, server }) => {
  server.setContent('/', `
    <title>Title</title>
    <button onmouseenter="alert('Hovered')" onclick="alert('Pressed')">Action</button>
  `, 'text/html');

  await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  });

  expect(await client.callTool({
    name: 'browser_hover',
    arguments: { element: 'Action', target: 'e2' },
  })).toHaveResponse({
    isError: undefined,
    modalState: `- ["alert" dialog with message "Hovered"]: can be handled by browser_handle_dialog`,
  });

  await client.callTool({
    name: 'browser_handle_dialog',
    arguments: { accept: true },
  });

  await client.callTool({
    name: 'browser_evaluate',
    arguments: { target: 'e2', function: '(el) => el.focus()' },
  });

  expect(await client.callTool({
    name: 'browser_press_key',
    arguments: { key: 'Space' },
  })).toHaveResponse({
    isError: undefined,
    modalState: `- ["alert" dialog with message "Pressed"]: can be handled by browser_handle_dialog`,
  });

  await client.callTool({
    name: 'browser_handle_dialog',
    arguments: { accept: true },
  });
});

test('dialog during type with submit does not press Enter', async ({ client, server }) => {
  server.setContent('/', `
    <title>Title</title>
    <form onsubmit="document.title = 'Submitted'; return false;">
      <input aria-label="Query" oninput="alert('Typed ' + this.value)">
    </form>
  `, 'text/html');

  await client.callTool({
    name: 'browser_navigate',
    arguments: { url: server.PREFIX },
  });

  expect(await client.callTool({
    name: 'browser_type',
    arguments: {
      element: 'Query',
      target: 'e2',
      text: 'hello',
      submit: true,
    },
  })).toHaveResponse({
    isError: undefined,
    modalState: `- ["alert" dialog with message "Typed hello"]: can be handled by browser_handle_dialog`,
  });

  expect(await client.callTool({
    name: 'browser_handle_dialog',
    arguments: { accept: true },
  })).toHaveResponse({
    modalState: undefined,
    page: expect.stringContaining(`- Page Title: Title`),
  });
});
