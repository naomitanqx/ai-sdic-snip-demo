import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface Link {
  code: string;
  url: string;
  shortUrl: string;
  hits: number;
  createdAt: string;
}

const API_BASE = 'http://localhost:3000/api/links';

@Injectable({ providedIn: 'root' })
export class LinksService {
  private http = inject(HttpClient);

  createLink(url: string): Observable<Link> {
    return this.http.post<Link>(API_BASE, { url });
  }

  getLinks(): Observable<Link[]> {
    return this.http.get<Link[]>(API_BASE);
  }
}
