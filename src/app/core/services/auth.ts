import { Injectable, inject } from '@angular/core';
import {
  Auth as FirebaseAuth, // ← add this alias
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  UserCredential,
} from '@angular/fire/auth';
import { from, Observable } from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  // Inject the Firebase Auth instance
  private readonly auth = inject(FirebaseAuth);

  /**
   * Logs a user in with Email and Password.
   * Wraps the Firebase Promise in an Observable.
   */
  login(email: string, password: string): Observable<UserCredential> {
    const promise = signInWithEmailAndPassword(this.auth, email, password);
    return from(promise);
  }

  /**
   * Registers a new user with Email and Password.
   * Wraps the Firebase Promise in an Observable.
   */
  register(email: string, password: string): Observable<UserCredential> {
    const promise = createUserWithEmailAndPassword(this.auth, email, password);
    return from(promise);
  }

  // (Optional extra credit prep)
  // We can add Google login here later if you decide to go for it!
}
