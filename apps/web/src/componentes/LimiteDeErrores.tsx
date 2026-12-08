import { Component, type ErrorInfo, type ReactNode } from 'react';

export interface LimiteDeErroresProps {
  /** Qué mostrar si algo adentro falla al cargarse o al dibujarse. */
  alternativa: (reintentar: () => void) => ReactNode;
  children: ReactNode;
}

interface Estado {
  fallo: boolean;
}

/**
 * Atrapa lo que falle al dibujar o al descargar un chunk (red mala, o un deploy nuevo que dejó sin archivo al hash viejo)
 * para que una parte rota no deje la página en blanco. Es la única forma de hacerlo en React: tiene que ser una clase.
 */
export class LimiteDeErrores extends Component<LimiteDeErroresProps, Estado> {
  override state: Estado = { fallo: false };

  static getDerivedStateFromError(): Estado {
    return { fallo: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Falló una parte de la pantalla:', error.message, info.componentStack);
  }

  private reintentar = (): void => this.setState({ fallo: false });

  override render(): ReactNode {
    return this.state.fallo ? this.props.alternativa(this.reintentar) : this.props.children;
  }
}
