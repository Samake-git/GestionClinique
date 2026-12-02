import { Component, Input } from '@angular/core';
import { Permission, permissionActionLabels, permissionServiceLabels } from '../interfaces/permission.model';

@Component({
  selector: 'app-permission-picker',
  standalone: true,
  template: `
    <div class="picker-heading">
      <div>
        <h3>Autorisations</h3>
        <p class="muted" role="status">{{ selected.size }} {{ selected.size === 1 ? 'autorisation sélectionnée' : 'autorisations sélectionnées' }}</p>
      </div>
      <label class="ui-field permission-filter">Filtrer par service
      <select #filtre [value]="service" (change)="service = filtre.value">
        <option value="">Tous les services</option>
        @for (group of groups; track group.label) { <option [value]="group.label">{{ group.label }}</option> }
      </select>
      </label>
    </div>
    <div class="permission-grid">
      @for (group of groups; track group.label) {
        @if (!service || service === group.label) {
        <fieldset class="permission-card" [disabled]="disabled" [class.has-permission]="actives(group.actions) > 0">
          <legend>{{ group.label }} <span class="permission-count">{{ actives(group.actions) }}/{{ group.actions.length }}</span></legend>
          @for (action of group.actions; track action.code) {
            <label [class.interdite]="interdites.includes(action.code)">
              <input type="checkbox" [checked]="selected.has(action.code) && !interdites.includes(action.code)"
                     [disabled]="interdites.includes(action.code)" (change)="toggle(action.code, $event)">
              {{ action.label }}
              @if (interdites.includes(action.code)) { <small>Non autorisé pour ce rôle</small> }
            </label>
          }
        </fieldset>
        }
      }
    </div>
  `,
  styles: [`
    .picker-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem 1rem; margin: .9rem 0; }
    .picker-heading h3, .picker-heading p { margin: 0; }
    .picker-heading h3 { font: 700 1.12rem/1.3 var(--title-font); }
    .picker-heading p { margin-top: .2rem; font-size: .87rem; }
    .permission-filter { margin: 0; }
    .permission-count { font-size: .72rem; font-weight: 600; color: var(--muted); white-space: nowrap; }
    .permission-card { border-radius: 11px; background: var(--surface-muted); }
    .permission-card.has-permission { background: #f0faf6; border-color: #a0c9be; }
    .permission-card label { padding: .15rem .25rem; line-height: 1.3; }
    .interdite { opacity: .6; }
    .interdite small { display: block; margin-left: 1.6rem; font-size: .75rem; color: var(--muted); }
    .permission-card:not(:disabled) label:hover { background: var(--accent-soft); border-radius: 6px; }
  `],
})
export class PermissionPickerComponent {
  @Input({required: true}) selected!: Set<Permission>;
  @Input() disabled = false;
  /** Droits que le rôle du compte ne peut pas recevoir (ex. annuler un encaissement pour un réceptionniste). */
  @Input() set interdites(codes: Permission[]) {
    this._interdites = codes;
    codes.forEach(code => this.selected?.delete(code));
  }
  get interdites(): Permission[] { return this._interdites; }
  private _interdites: Permission[] = [];
  service = '';
  groups: {label: string; actions: {code: Permission; label: string}[]}[] = [];

  @Input({required: true}) set catalog(permissions: Permission[]) {
    const groups = new Map<string, {code: Permission; label: string}[]>();
    for (const code of permissions) {
      const [service, action] = code.split('.');
      const actions = groups.get(service) ?? [];
      actions.push({code, label: permissionActionLabels[code] ?? permissionActionLabels[action] ?? action});
      groups.set(service, actions);
    }
    this.groups = Array.from(groups, ([service, actions]) => ({label: permissionServiceLabels[service] ?? service, actions}));
  }

  toggle(code: Permission, event: Event): void {
    if ((event.target as HTMLInputElement).checked) this.selected.add(code);
    else this.selected.delete(code);
  }

  actives(actions: {code: Permission}[]): number {
    return actions.filter(action => this.selected.has(action.code)).length;
  }
}
