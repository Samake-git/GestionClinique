import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OrdonnanceDialogComponent } from './ordonnance-dialog.component';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';
import { Prescription } from '../interfaces/prescription.model';

describe('OrdonnanceDialogComponent', () => {
  let component: OrdonnanceDialogComponent;
  let fixture: ComponentFixture<OrdonnanceDialogComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OrdonnanceDialogComponent],
      providers: [{provide: MAT_DIALOG_DATA, useValue: {prescription: {} as Prescription, details: []}}]
    })
    .compileComponents();

    fixture = TestBed.createComponent(OrdonnanceDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
