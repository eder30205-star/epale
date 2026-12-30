import React from "react";
export default class PostErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <div role="status" style={{padding:16}}>No se pudo mostrar esta publicación. <button onClick={() => this.setState({failed:false})}>Reintentar</button></div>;
    return this.props.children;
  }
}
