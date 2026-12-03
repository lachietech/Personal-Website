// The original DOM controllers keep their own document, cart, dialogs and printing.
export function UniformAdmin({ app }) {
  return (
    <iframe
      className="website-admin-frame"
      title="Uniform Shop administration"
      src={`/static/clientportal/uniforms/index.html?app=${encodeURIComponent(app.id)}`}
    />
  );
}
