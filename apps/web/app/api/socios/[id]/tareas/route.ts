import { NextRequest, NextResponse } from 'next/server';
import { esResponsableDeOrg, esUuid, identidadesDeSesion, ObraAccessError, respuestaSinAcceso } from '@/lib/obra-access';
import { socioEsContactoDeOrg } from '@/lib/socios/agenda-access';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: socioId } = await params;
    const { user, supabase, socioIds } = await identidadesDeSesion();
    if (!esUuid(socioId)) throw new ObraAccessError(400, 'Contratista inválido.');

    const { data: socio, error: socioError } = await supabase
      .from('socios')
      .select('id, org_id, nombre, email')
      .eq('id', socioId)
      .maybeSingle();
    if (socioError) throw socioError;
    if (!socio) throw new ObraAccessError(404, 'Contratista no encontrado.');

    // Lo ve el propio contratista o el responsable de la organización.
    const esPropio = socioIds.includes(socioId);
    const organizacionId = request.headers.get('x-organizacion-id') || socio.org_id;
    if (!esUuid(organizacionId)) throw new ObraAccessError(400, 'Falta la organización.');
    if (!esPropio && !(await esResponsableDeOrg(supabase, user, organizacionId))) {
      throw new ObraAccessError(403, 'No podés ver las tareas de este contratista.');
    }
    if (!(await socioEsContactoDeOrg(supabase, socioId, organizacionId))) {
      throw new ObraAccessError(403, 'Este contratista no trabaja con esa organización.');
    }

    let tareasQuery = supabase
      .from('tareas')
      .select(`
        id,
        title,
        descripcion,
        estado,
        responsable,
        prioridad,
        avance,
        fecha_inicio_estimada,
        fecha_fin_estimada,
        fecha_inicio_real,
        fecha_fin_real,
        obra_id,
        elemento_id,
        created_at,
        updated_at,
        elemento:elementos(
          id,
          nombre,
          categoria,
          subcategoria,
          descripcion,
          unidad,
          cantidad
        ),
        obra:obras(
          id,
          name,
          address
        )
      `)
      .eq('org_id', organizacionId);

    // El nombre y el teléfono los edita el contratista: no sirven para dar acceso.
    const filtros = [`responsable_socio_id.eq.${socioId}`, `cuadrilla_id.eq.${socioId}`];
    const email = esPropio ? user.email : socio.email;
    if (email && !/["\\]/.test(email)) filtros.push(`responsable.eq."${email}"`);
    tareasQuery = tareasQuery.or(filtros.join(','));

    // Ordenar por fecha de creación descendente
    const { data: tareas, error: tareasError } = await tareasQuery
      .order('created_at', { ascending: false });

    if (tareasError) {
      console.error('[ERROR_TAREAS_QUERY]', tareasError);
      
      return NextResponse.json(
        { success: false, error: 'Error al obtener tareas', details: tareasError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: tareas || [],
      meta: {
        socio_id: socioId,
        socio_nombre: socio.nombre,
        total_tareas: (tareas || []).length,
        metodo: 'responsable (email)',
      },
    });
  } catch (error) {
    const sinAcceso = respuestaSinAcceso(error);
    if (sinAcceso) return sinAcceso;
    console.error('[ERROR_SOCIOS_TAREAS]', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Error interno al obtener tareas',
      },
      { status: 500 }
    );
  }
}

