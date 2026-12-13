/**
 * Ловит ошибки отрисовки экрана (например, видеокарта сбросила WebGL-контекст), чтобы
 * программа не превращалась в пустой экран: показывает сообщение и кнопку перезапуска экрана.
 */
import { Component } from 'react';
import { updateSettings } from '../state/settingsStore.js';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="grid h-full place-items-center bg-[#070a10] p-6 text-white">
        <div className="max-w-md space-y-4 text-center">
          <p className="font-display text-2xl uppercase">Графика не запустилась</p>
          <p className="text-sm text-white/60">
            Видеокарта сбросила 3D-контекст или не хватило памяти. Попробуйте ещё раз или снизьте качество графики.
          </p>
          <p className="break-words font-mono text-xs text-white/40">{String(this.state.error?.message ?? this.state.error)}</p>
          <div className="flex justify-center gap-2">
            <button type="button" className="rounded-xl border border-white/20 px-4 py-2 hover:bg-white/10" onClick={() => this.setState({ error: null })}>
              Ещё раз
            </button>
            <button
              type="button"
              className="rounded-xl bg-[#22d8c2] px-4 py-2 font-semibold text-black"
              onClick={() => {
                updateSettings({ quality: 'low' });
                this.setState({ error: null });
              }}
            >
              Низкая графика
            </button>
            {this.props.onMenu && (
              <button type="button" className="rounded-xl border border-white/20 px-4 py-2 hover:bg-white/10" onClick={this.props.onMenu}>
                Меню
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
