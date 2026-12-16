import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SystemstatusService } from '../../core/systemstatus/systemstatus.service';
import { VersionService } from '../../core/version/version.service';
import { Fusszeile } from './fusszeile';

describe('Fusszeile', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Fusszeile],
      providers: [
        provideRouter([]),
        {
          provide: SystemstatusService,
          useValue: {
            beobachten: () => of({ backend: true, datenbank: false, anmeldeserver: true }),
          },
        },
        {
          provide: VersionService,
          useValue: { frontend: { version: '0.1.0' }, stage: () => 'DEV' },
        },
      ],
    }).compileComponents();
  });

  it('zeigt Copyright, Systemstatus und rechtliche Links, nie die Version', async () => {
    const fixture = TestBed.createComponent(Fusszeile);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.copyright')?.textContent).toBe('© Björn Bochmann');
    expect(element.querySelector('.status')?.textContent).toContain('Datenbank nicht erreichbar');
    expect(element.querySelector('nav')?.getAttribute('aria-label')).toBe('Rechtliches');
    expect(element.querySelector('app-version-anzeige')).toBeNull();
    expect(element.textContent).not.toContain('v0.1.0');
    expect(element.classList.contains('app')).toBe(false);
  });

  it('zeigt ohne Systemstatus nur Copyright und Links', async () => {
    const fixture = TestBed.createComponent(Fusszeile);
    fixture.componentRef.setInput('status', false);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.status')).toBeNull();
    expect(element.querySelector('.version')).toBeNull();
    expect(element.querySelector('.copyright')?.textContent).toBe('© Björn Bochmann');
  });

  it('zeigt in der Shell nur die rechtlichen Links', async () => {
    const fixture = TestBed.createComponent(Fusszeile);
    fixture.componentRef.setInput('variante', 'app');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.classList.contains('app')).toBe(true);
    expect(element.querySelector('nav')?.getAttribute('aria-label')).toBe('Rechtliches');
    expect(element.querySelector('.copyright')).toBeNull();
    expect(element.querySelector('.status')).toBeNull();
    expect(element.querySelector('.version')).toBeNull();
  });
});
