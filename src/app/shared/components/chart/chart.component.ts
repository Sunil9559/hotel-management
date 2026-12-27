import { AfterViewInit, Component, ElementRef, Input, NgZone, OnChanges, OnDestroy, ViewChild, inject } from '@angular/core';
import { Chart, ChartConfiguration, registerables } from 'chart.js';

Chart.register(...registerables);

/**
 * Thin Chart.js wrapper. Pass a new `config` object to redraw
 * (configs are built by shared/utilities/chart.utils.ts).
 */
@Component({
  selector: 'app-chart',
  standalone: true,
  template: `
    <div class="chart-box" [style.height.px]="height">
      <canvas #canvas [attr.aria-label]="ariaLabel" role="img"></canvas>
      @if (empty) {
        <div class="chart-empty">{{ emptyMessage }}</div>
      }
    </div>
  `,
  styles: [
    `
      .chart-box {
        position: relative;
        width: 100%;
      }
      .chart-empty {
        position: absolute;
        inset: 0;
        display: grid;
        place-items: center;
        color: var(--text-muted);
        font-size: 0.88rem;
        background: color-mix(in srgb, var(--surface) 75%, transparent);
      }
    `,
  ],
})
export class ChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) config!: ChartConfiguration;
  @Input() height = 280;
  @Input() ariaLabel = 'Chart';
  /** Shows an overlay message when there is nothing to plot. */
  @Input() empty = false;
  @Input() emptyMessage = 'No data for this period';
  @ViewChild('canvas', { static: true }) canvas!: ElementRef<HTMLCanvasElement>;

  private readonly zone = inject(NgZone);
  private chart?: Chart;
  private viewReady = false;

  ngAfterViewInit(): void {
    this.viewReady = true;
    this.render();
  }

  ngOnChanges(): void {
    if (this.viewReady) this.render();
  }

  private render(): void {
    if (!this.config) return;
    // Chart.js animations run outside Angular so they don't trigger change detection.
    this.zone.runOutsideAngular(() => {
      this.chart?.destroy();
      this.chart = new Chart(this.canvas.nativeElement, this.config);
    });
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }
}
