import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  collection,
  collectionData,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  orderBy,
  Timestamp,
} from '@angular/fire/firestore';
import { Observable } from 'rxjs';

export interface Transaction {
  id?: string;
  title: string;
  amount: number;
  category: string;
  date: Timestamp | Date;
  notes?: string;
  type: 'income' | 'expense';
  userId: string;
}

@Injectable({
  providedIn: 'root',
})
export class TransactionService {
  private readonly firestore = inject(Firestore);

  /**
   * Returns a real-time stream of all transactions for a given user,
   * ordered by date descending.
   */
  getTransactions(userId: string): Observable<Transaction[]> {
    const ref = collection(this.firestore, 'transactions');
    const q = query(ref, where('userId', '==', userId), orderBy('date', 'desc'));
    return collectionData(q, { idField: 'id' }) as Observable<Transaction[]>;
  }

  /**
   * Adds a new transaction document to Firestore.
   */
  async addTransaction(data: Omit<Transaction, 'id'>): Promise<void> {
    const ref = collection(this.firestore, 'transactions');
    await addDoc(ref, data);
  }

  /**
   * Updates an existing transaction by its document ID.
   */
  async updateTransaction(id: string, data: Partial<Transaction>): Promise<void> {
    const ref = doc(this.firestore, `transactions/${id}`);
    await updateDoc(ref, data);
  }

  /**
   * Deletes a transaction by its document ID.
   */
  async deleteTransaction(id: string): Promise<void> {
    const ref = doc(this.firestore, `transactions/${id}`);
    await deleteDoc(ref);
  }
}
