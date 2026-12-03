import { useEffect } from "react";

export function UniformShopApp() {
  useEffect(() => {
    window.location.replace("/clientportal/website-admin?site=uniforms");
  }, []);
  return (
    <p className="portal-loading">
      Opening the Uniform Shop in your client portal...
    </p>
  );
}
