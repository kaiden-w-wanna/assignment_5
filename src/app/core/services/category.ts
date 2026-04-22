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
} from '@angular/fire/firestore';
import { Observable } from 'rxjs';

export interface Category {
  id?: string;
  name: string;
  icon: string;
  color: string;
  type: 'income' | 'expense';
  uid: string;
}

@Injectable({
  providedIn: 'root',
})
export class CategoryService {
  private readonly firestore = inject(Firestore);

  getCategories(uid: string): Observable<Category[]> {
    const ref = collection(this.firestore, 'categories');
    const q = query(ref, where('uid', '==', uid));
    return collectionData(q, { idField: 'id' }) as Observable<Category[]>;
  }

  async addCategory(data: Omit<Category, 'id'>): Promise<void> {
    const ref = collection(this.firestore, 'categories');
    await addDoc(ref, data);
  }

  async updateCategory(id: string, data: Partial<Category>): Promise<void> {
    const ref = doc(this.firestore, `categories/${id}`);
    await updateDoc(ref, data);
  }

  async deleteCategory(id: string): Promise<void> {
    const ref = doc(this.firestore, `categories/${id}`);
    await deleteDoc(ref);
  }
}
