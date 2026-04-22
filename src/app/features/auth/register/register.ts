import { Component, inject, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { AuthService } from '../../../core/services/auth';

// NEW: Import Firestore and Auth tools
import { Firestore, doc, setDoc } from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
  ],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class RegisterComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  // NEW: Inject Firestore and Firebase Auth
  private readonly firestore = inject(Firestore);
  private readonly fireAuth = inject(Auth);

  form!: FormGroup;
  loading = false;
  errorMsg = '';

  ngOnInit(): void {
    this.form = this.fb.group(
      {
        email: [
          '',
          [
            Validators.required,
            Validators.pattern(/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/),
          ],
        ],
        password: ['', [Validators.required, Validators.minLength(6)]],
        confirmPassword: ['', [Validators.required]],
      },
      { validators: this.passwordsMatchValidator },
    );
  }

  get emailCtrl() {
    return this.form.get('email')!;
  }
  get passCtrl() {
    return this.form.get('password')!;
  }
  get confirmCtrl() {
    return this.form.get('confirmPassword')!;
  }

  passwordsMatchValidator(group: FormGroup) {
    const pass = group.get('password')?.value;
    const confirm = group.get('confirmPassword')?.value;
    return pass === confirm ? null : { mismatch: true };
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading = true;
    this.errorMsg = '';

    this.authService.register(this.emailCtrl.value, this.passCtrl.value).subscribe({
      next: async (credential) => {
        // NEW LOGIC: Get the newly created user
        const user = credential.user;

        if (user) {
          // Point to the exact spot in the database: collection 'users', document ID = user.uid
          const userRef = doc(this.firestore, 'users', user.uid);

          // Save the exact schema we locked in
          await setDoc(userRef, {
            displayName: '', // Starts blank, they can update this in settings
            email: user.email,
            monthlyBudgets: {
              Entertainment: 0,
              Food: 0,
              Shopping: 0,
            },
          });
        }

        // After the document is safely created in Firestore, navigate to the dashboard
        this.loading = false;
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.errorMsg = err.message;
        this.loading = false;
      },
    });
  }
}
