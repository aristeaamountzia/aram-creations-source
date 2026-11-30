import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PortfolioDesignSettings } from '../src/components/PortfolioDesignSettings';

test('Portfolio settings inputs are connected to labels and icon actions have names', () => {
  const markup = renderToStaticMarkup(
    React.createElement(PortfolioDesignSettings, { onChange: () => {} })
  );
  const labeledIds = new Set(
    [...markup.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)].map(match => match[1])
  );
  const controls = [...markup.matchAll(/<(input|textarea|select)\b[^>]*>/g)].map(match => match[0]);

  assert.ok(controls.length > 0);
  for (const control of controls) {
    const id = control.match(/\bid="([^"]+)"/)?.[1];
    assert.ok(id && labeledIds.has(id), `Expected a visible label associated with ${control}`);
  }

  const buttons = [...markup.matchAll(/<button\b([^>]*)>(.*?)<\/button>/gs)];
  for (const [, attributes, content] of buttons) {
    const hasName = /\baria-label="[^"]+"/.test(attributes) ||
      /\btitle="[^"]+"/.test(attributes) ||
      content.replace(/<[^>]+>/g, '').trim().length > 0;
    assert.ok(hasName, `Expected an accessible name for button: ${content}`);
  }
});
