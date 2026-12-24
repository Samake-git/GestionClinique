import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ParPortions } from './par-portions';

@Component({standalone: true, template: `@for (n of portion.de(liste); track n) { <i>{{ n }}</i> } @if (portion.reste(liste); as r) { <button (click)="portion.suite()">{{ r }}</button> }`})
class Essai { readonly portion = new ParPortions(10); readonly liste = Array.from({length: 130}, (_, i) => i); }

describe('ParPortions', () => {
  it('montre le début, puis la suite, et tout à l’impression', () => {
    const f = TestBed.createComponent(Essai), lignes = () => f.nativeElement.querySelectorAll('i').length;
    f.detectChanges();
    expect(lignes()).toBe(10);
    expect(f.nativeElement.querySelector('button').textContent).toBe('120');
    f.nativeElement.querySelector('button').click();
    f.detectChanges();
    expect(lignes()).toBe(50);
    window.dispatchEvent(new Event('beforeprint'));
    expect(lignes()).toBe(130);
    window.dispatchEvent(new Event('afterprint'));
    f.detectChanges();
    expect(lignes()).toBe(50);
  });
});
