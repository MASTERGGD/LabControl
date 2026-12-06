import { useAuth } from '../context/AuthContext';
import usePermission from './usePermission';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));

test('reconoce Cobranza sin conceder operación por el rol administrativo', () => {
  const aviso = jest.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    useAuth.mockReturnValue({ usuario: {
      rol: 'ADMINISTRATIVO', permisos: ['cobranza:supervisar', 'cobranza:consultar_departamento'],
    } });
    const supervisora = usePermission();
    expect(supervisora.can('cobranza:operar')).toBe(false);
    expect(supervisora.canAll(['cobranza:supervisar', 'cobranza:consultar_departamento'])).toBe(true);

    useAuth.mockReturnValue({ usuario: { rol: 'ADMINISTRATIVO', permisos: ['cobranza:operar'] } });
    const operadora = usePermission();
    expect(operadora.can('cobranza:operar')).toBe(true);
    expect(operadora.can('cobranza:supervisar')).toBe(false);
    expect(aviso).not.toHaveBeenCalled();
  } finally {
    aviso.mockRestore();
    useAuth.mockReset();
  }
});
