import React from 'react';
import { Link } from 'react-router-dom';
import './Login.css';

export default function SolicitarRecuperacion() {
  return (
    <div className="siga-login">
      <main className="siga-login__layout">
        <section className="siga-login__access" aria-labelledby="siga-recovery-title">
          <header className="siga-login__header">
            <div className="siga-login__brand">
              <span className="siga-login__brand-icon">
                <img src="/icons/icon-192.png" alt="" draggable="false" />
              </span>
              <span>
                <span className="siga-login__brand-name">SIGA UTECAN</span>
                <span className="siga-login__brand-subtitle">Universidad Tecnológica de Candelaria</span>
              </span>
            </div>
          </header>

          <div className="siga-login__form-panel">
            <h1 id="siga-recovery-title" className="siga-login__form-title">Recupera el acceso a tu cuenta</h1>
            <p className="siga-login__form-copy">
              Durante la etapa piloto, el restablecimiento de contraseña es atendido por el administrador de SIGA.
            </p>

            <div className="my-5 rounded-xl bg-[#F1E9D4] px-5 py-4 text-sm leading-6 text-[#002F29]">
              <h2 className="font-bold">¿Qué debes hacer?</h2>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Contacta al administrador de SIGA o al responsable de tu área.</li>
                <li>Indica tu nombre y correo institucional.</li>
                <li>El administrador generará una contraseña temporal para tu cuenta.</li>
              </ol>
            </div>

            <p className="siga-login__fine-print">
              Por seguridad, nunca envíes tu contraseña actual por correo o mensajería.
            </p>
            <Link to="/login" className="siga-login__submit mt-5 text-center no-underline">
              Volver a iniciar sesión
            </Link>
            <p className="siga-login__restricted">Conexión segura · Soporte institucional UTECAN</p>
          </div>
        </section>

        <section className="siga-login__welcome" aria-labelledby="siga-recovery-welcome">
          <h2 id="siga-recovery-welcome">Tu acceso, protegido.</h2>
        </section>
      </main>
    </div>
  );
}

export function AuthShell({ children }) {
  return <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50 to-emerald-100 px-4 py-10">
    <div className="mx-auto mb-6 flex max-w-md items-center justify-center gap-3">
      <img src="/icons/icon-192.png" alt="UTECAN" className="h-14 w-14 rounded-xl bg-white object-contain p-1 shadow" />
      <div><div className="text-2xl font-black tracking-[0.18em] text-slate-950">SIGA</div><div className="text-xs text-slate-600">Universidad Tecnológica de Candelaria</div></div>
    </div>
    <main className="mx-auto max-w-md rounded-2xl border border-white/80 bg-white/95 p-7 shadow-xl sm:p-8">{children}</main>
    <p className="mx-auto mt-6 max-w-md text-center text-xs text-slate-500">Conexión segura · Soporte institucional UTECAN</p>
  </div>;
}
