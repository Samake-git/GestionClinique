import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OrdonnanceDetailComponent } from './ordonnance-detail.component';
import { Prescription } from '../interfaces/prescription.model';

describe('OrdonnanceDetailComponent', () => {
  let component: OrdonnanceDetailComponent;
  let fixture: ComponentFixture<OrdonnanceDetailComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OrdonnanceDetailComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(OrdonnanceDetailComponent);
    component = fixture.componentInstance;
    component.prescription = {} as Prescription;
    component.prescriptionDetails = [];
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
