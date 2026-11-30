import { Component } from '@angular/core';
import { Router, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { LoginComponent } from './login/login.component';
import { AuthService } from './service/auth.service';
import { canAccess, staffNavigation } from './staff-access';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterModule, MatButtonModule, MatIconModule, MatListModule, MatSidenavModule, MatToolbarModule, LoginComponent],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent {
  readonly title = 'clinic-management';
  readonly navigation = staffNavigation;

  constructor(readonly auth: AuthService, private router: Router) {}

  canOpen(item: typeof staffNavigation[number]): boolean {
    return canAccess(this.auth, item.access);
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
