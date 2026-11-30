import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogTextReplacer } from '../src/lib/catalog-find-replace';

test('whole-word replacement handles Greek text, case, punctuation and longer words', () => {
    const replace = catalogTextReplacer('άνθος', 'λουλούδι', { caseSensitive: false, wholeWord: true, deleteOnly: false });
    assert.equal(replace('ΆΝΘΟΣ, άνθος ανθοδέσμη υπεράνθος άνθος1'), 'λουλούδι, λουλούδι ανθοδέσμη υπεράνθος άνθος1');
});

test('bulk text search and replacement treat punctuation and dollar notation literally', () => {
    const replace = catalogTextReplacer('[A]+', '$& / $1', { caseSensitive: true, wholeWord: false, deleteOnly: false });
    assert.equal(replace('[A]+ / [a]+ / A'), '$& / $1 / [a]+ / A');
});

test('bulk delete keeps unmatched text exactly as entered', () => {
    const remove = catalogTextReplacer('δοκιμή', '', { caseSensitive: false, wholeWord: true, deleteOnly: true });
    assert.equal(remove('  Αρχικό  κείμενο  '), '  Αρχικό  κείμενο  ');
    assert.equal(remove('Πρώτη δοκιμή σήμερα'), 'Πρώτη σήμερα');
});
