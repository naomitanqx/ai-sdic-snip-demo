import { Component, OnInit, inject, signal } from '@angular/core';
import { Link, LinksService } from './links.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  private svc = inject(LinksService);

  readonly url = signal('');
  readonly urlError = signal('');
  readonly submitting = signal(false);
  readonly submitError = signal('');
  readonly newLink = signal<Link | null>(null);
  readonly links = signal<Link[]>([]);

  ngOnInit(): void {
    this.loadLinks();
  }

  private isValidUrl(raw: string): boolean {
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  submit(event: SubmitEvent): void {
    event.preventDefault();
    this.urlError.set('');
    this.submitError.set('');
    this.newLink.set(null);

    const raw = this.url().trim();
    if (!this.isValidUrl(raw)) {
      this.urlError.set('Enter a valid http or https URL.');
      return;
    }

    this.submitting.set(true);
    this.svc.createLink(raw).subscribe({
      next: (link) => {
        this.newLink.set(link);
        this.url.set('');
        this.submitting.set(false);
        this.loadLinks();
      },
      error: (err) => {
        const msg: string = err.error?.error ?? err.message ?? 'Network error';
        this.submitError.set(msg);
        this.submitting.set(false);
      },
    });
  }

  loadLinks(): void {
    this.svc.getLinks().subscribe({
      next: (list) => this.links.set(list),
      error: () => {},
    });
  }
}
