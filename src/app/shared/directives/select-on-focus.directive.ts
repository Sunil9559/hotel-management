import { Directive, ElementRef, HostListener, inject } from '@angular/core';

/** Selects the input's content on focus so numeric fields can be overwritten quickly. */
@Directive({ selector: 'input[appSelectOnFocus]', standalone: true })
export class SelectOnFocusDirective {
  private readonly el = inject<ElementRef<HTMLInputElement>>(ElementRef);

  @HostListener('focus')
  onFocus(): void {
    setTimeout(() => this.el.nativeElement.select());
  }
}
