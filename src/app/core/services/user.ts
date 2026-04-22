import { Injectable, inject } from '@angular/core';
import { Firestore, doc, docData, updateDoc } from '@angular/fire/firestore';
import { Observable } from 'rxjs';

// This interface makes sure we don't accidentally misspell our exact field names later!
export interface UserProfile {
  displayName?: string;
  email?: string;
  monthlyBudgets?: {
    Entertainment: number;
    Food: number;
    Shopping: number;
  };
  themePreference?: string;
}

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private readonly firestore = inject(Firestore);

  /**
   * Fetches the user's document from Firestore in real-time.
   * If the database changes, your dashboard will update instantly!
   */
  getUserProfile(uid: string): Observable<UserProfile> {
    const userRef = doc(this.firestore, `users/${uid}`);
    // docData returns an Observable of the document's contents
    return docData(userRef) as Observable<UserProfile>;
  }

  /**
   * Updates specific fields in the user's document.
   */
  async updateUserProfile(uid: string, data: Partial<UserProfile>): Promise<void> {
    const userRef = doc(this.firestore, `users/${uid}`);
    // updateDoc only touches the fields you pass it, leaving the rest of the document alone
    return updateDoc(userRef, data);
  }
}
