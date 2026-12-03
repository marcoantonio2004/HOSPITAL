import { PDFDocument, rgb, StandardFonts, PDFPage, PDFFont } from 'pdf-lib';
import { Response } from 'express';
import fs from 'fs';
import path from 'path';
import { LogoConfigService } from './logoConfig';
import { PDFGeneratorService } from './pdfGenerator';

export class OfficialPdfService {
  private static getTemplatePath(filename: string): string | null {
        const candidates = [
            path.resolve(__dirname, '../assets/templates', filename),
            path.resolve(__dirname, 'assets/templates', filename),
            path.resolve(__dirname, 'backend/src/assets/templates', filename),
            path.resolve(__dirname, 'backend/dist/assets/templates', filename),
            path.resolve(__dirname, '../../src/assets/templates', filename),
            path.resolve(process.cwd(), 'backend/src/assets/templates', filename),
            path.resolve(process.cwd(), 'backend/dist/assets/templates', filename),
            path.resolve(process.cwd(), 'src/assets/templates', filename),
            path.resolve(process.cwd(), 'dist/assets/templates', filename),
            path.resolve('/var/task/backend/src/assets/templates', filename),
            path.resolve('/var/task/backend/dist/assets/templates', filename),
        ];
        for (const c of candidates) {
            if (fs.existsSync(c))
                return c;
        }
        return null;
    }
    private static formatFecha(val: any): string {
        if (!val)
            return '--';
        if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
            const parts = val.substring(0, 10).split('-');
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        try {
            const d = new Date(val);
            if (isNaN(d.getTime()))
                return String(val).substring(0, 10);
            const day = String(d.getUTCDate()).padStart(2, '0');
            const month = String(d.getUTCMonth() + 1).padStart(2, '0');
            const year = d.getUTCFullYear();
            return `${day}/${month}/${year}`;
        }
        catch {
            return String(val);
        }
    }
    private static async dibujarHeaderLogos(pdfDoc: PDFDocument, page: PDFPage, topY = 12, maxH = 46) {
        const { width, height } = page.getSize();
        const config = LogoConfigService.getConfig();
        const yPos = height - topY - maxH;
        try {
            if (config.tipo_encabezado === 'banner') {
                const bannerBuf = LogoConfigService.getActiveBuffer('banner');
                if (bannerBuf) {
                    const img = await pdfDoc.embedPng(bannerBuf).catch(() => null);
                    if (img) {
                        page.drawImage(img, { x: 30, y: yPos, width: width - 60, height: maxH });
                        return;
                    }
                }
            }
            const izqBuf = LogoConfigService.getActiveBuffer('izquierdo');
            if (izqBuf) {
                const imgIzq = await pdfDoc.embedPng(izqBuf).catch(() => null);
                if (imgIzq) {
                    page.drawImage(imgIzq, { x: 26, y: yPos, width: 120, height: maxH });
                }
            }
            const derBuf = LogoConfigService.getActiveBuffer('derecho');
            if (derBuf) {
                const imgDer = await pdfDoc.embedPng(derBuf).catch(() => null);
                if (imgDer) {
                    page.drawImage(imgDer, { x: width - 165, y: yPos, width: 138, height: maxH });
                }
            }
        }
        catch (e) {
            console.error('Error dibujando logos en plantilla oficial:', e);
        }
    }
    private static drawText(page: PDFPage, text: any, x: number, topY: number, font: PDFFont, size = 8, maxWidth?: number) {
        if (text === undefined || text === null || text === '')
            return;
        const { height } = page.getSize();
        const str = String(text);
        page.drawText(str, {
            x,
            y: height - topY,
            size,
            font,
            color: rgb(0, 0, 0),
            maxWidth,
        });
    }
    private static sendDoc(res: Response, filename: string, bytes: Uint8Array) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${filename}.pdf"`);
        res.send(Buffer.from(bytes));
    }
    public static async generarHojaFrontal(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('hoja_frontal.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarHojaFrontal(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 24, 107, fontBold, 8);
        this.drawText(page, paciente.expediente_clinico, 397, 107, fontBold, 8.5);
        this.drawText(page, this.formatFecha(datos.fecha || new Date()), 493, 107, font, 8.5);
        this.drawText(page, nombreComp, 24, 131, fontBold, 8.5);
        this.drawText(page, this.formatFecha(paciente.fecha_nacimiento), 278, 131, font, 8);
        this.drawText(page, `${paciente.edad || '--'} años`, 397, 131, font, 8);
        if (esFem)
            this.drawText(page, 'X', 463, 137, fontBold, 7.5);
        if (esMasc)
            this.drawText(page, 'X', 522, 137, fontBold, 7.5);
        const dirPartes = [paciente.domicilio_municipio, paciente.domicilio_entidad].map((s) => String(s || '').trim()).filter(Boolean);
        const dirRaw = String(paciente.domicilio || '').replace(/^[,\s]+|[,\s]+$/g, '').trim();
        const dir = (dirRaw && dirRaw !== 'S/C' ? dirRaw : dirPartes.join(', ')) || 'San Felipe del Progreso';
        this.drawText(page, dir, 24, 156, font, 8, 360);
        this.drawText(page, paciente.telefono || 'Sin teléfono', 397, 156, font, 8);
        this.drawText(page, datos.personal_medico_tratante || paciente.medico_tratante || 'Dr(a). en turno', 24, 181, fontBold, 8);
        this.drawText(page, datos.cedula_profesional || 'En trámite', 397, 181, font, 8);
        const diags = Array.isArray(datos.diagnosticos_json) ? datos.diagnosticos_json : (datos.diagnostico ? [{ diagnostico: datos.diagnostico, fecha_atencion: this.formatFecha(new Date()) }] : []);
        let yRow = 218;
        for (let r = 0; r < Math.min(19, diags.length); r++) {
            const it = diags[r];
            if (it) {
                this.drawText(page, this.formatFecha(it.fecha_atencion || datos.fecha || new Date()), 24, yRow, font, 7.5);
                this.drawText(page, it.diagnostico || '', 120, yRow, fontBold, 8, 330);
                this.drawText(page, this.formatFecha(it.fecha_control || ''), 470, yRow, font, 7.5);
            }
            yRow += 24.5;
        }
        this.drawText(page, paciente.grupo_sanguineo || 'O', 24, 701, fontBold, 8.5);
        this.drawText(page, paciente.factor_rh || 'POSITIVO (+)', 320, 701, fontBold, 8.5);
        this.drawText(page, paciente.alergias || 'NEGADAS', 24, 725, fontBold, 8.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Hoja_Frontal_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarAvisoPrivacidad(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('aviso_privacidad.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarAvisoPrivacidad(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 44);
        if (datos.autoriza_transferencia !== false) {
            this.drawText(page, 'X', 68, 396, fontBold, 9);
        }
        else {
            this.drawText(page, 'X', 345, 396, fontBold, 9);
        }
        this.drawText(page, datos.unidad_medica || LogoConfigService.getUnidadMedica(), 26, 485, fontBold, 8);
        this.drawText(page, datos.municipio || 'San Felipe del Progreso', 26, 516, font, 8);
        const fechaVal = datos.fecha ? new Date(datos.fecha) : new Date();
        const dia = String(fechaVal.getDate());
        const mes = fechaVal.toLocaleDateString('es-MX', { month: 'long' });
        const anio = String(fechaVal.getFullYear()).slice(-2);
        this.drawText(page, dia, 150, 545, fontBold, 8);
        this.drawText(page, mes, 240, 545, fontBold, 8);
        this.drawText(page, anio, 385, 545, fontBold, 8);
        const nomFirma = datos.firma_nombre || `${paciente.nombre || ''} ${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''}`.trim();
        this.drawText(page, nomFirma, 200, 630, fontBold, 8.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Aviso_Privacidad_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarConsentimiento(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('consentimiento.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarConsentimiento(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 24, 105, fontBold, 8);
        this.drawText(page, datos.lugar || 'San Felipe del Progreso', 290, 105, font, 8);
        this.drawText(page, this.formatFecha(datos.fecha || new Date()), 400, 105, font, 8);
        this.drawText(page, datos.hora || '12:00', 508, 105, font, 8);
        this.drawText(page, nombreComp, 24, 131, fontBold, 8.5);
        this.drawText(page, this.formatFecha(paciente.fecha_nacimiento), 290, 131, font, 8);
        this.drawText(page, paciente.expediente_clinico, 400, 131, fontBold, 8.5);
        this.drawText(page, `${paciente.edad || '--'} años`, 24, 154, font, 8);
        if (esFem)
            this.drawText(page, 'X', 95, 155, fontBold, 7.5);
        if (esMasc)
            this.drawText(page, 'X', 158, 155, fontBold, 7.5);
        this.drawText(page, paciente.ocupacion || datos.ocupacion || 'Hogar / Campo', 210, 154, font, 8);
        this.drawText(page, paciente.estado_civil || 'Casada(o)', 400, 154, font, 8);
        const dom = paciente.domicilio || `${paciente.domicilio_municipio || ''}, ${paciente.domicilio_entidad || ''}`.trim() || 'San Felipe del Progreso';
        this.drawText(page, dom, 24, 177, font, 8, 540);
        this.drawText(page, datos.servicio || 'Cirugía General', 225, 200, fontBold, 8);
        this.drawText(page, datos.diagnosticos_clinicos || datos.diagnostico || 'Según expediente clínico', 140, 262, font, 7.5, 430);
        this.drawText(page, datos.estudios_previos || 'Biometría Hemática, Química Sanguínea, Tiempos de coagulación', 260, 313, font, 7.5, 310);
        this.drawText(page, datos.actos_anestesicos || 'Anestesia general balanceada / Bloqueo neuroaxial', 115, 364, font, 7.5, 450);
        this.drawText(page, datos.tratamiento_medico || 'Soluciones parenterales, analgesia y antibioticoterapia', 125, 414, font, 7.5, 440);
        this.drawText(page, datos.tratamiento_quirurgico || datos.procedimiento || 'Procedimiento programado según valoración', 145, 464, font, 7.5, 420);
        this.drawText(page, datos.riesgos_complicaciones || 'Infección, sangrado, dolor postoperatorio, reacción a medicamentos', 155, 514, font, 7.5, 410);
        this.drawText(page, datos.personal_medico_nombre || paciente.medico_tratante || 'Médico Tratante', 100, 700, fontBold, 7.5);
        this.drawText(page, datos.familiar_nombre || nombreComp, 380, 700, fontBold, 7.5);
        this.drawText(page, datos.testigo1_nombre || 'Testigo 1', 130, 750, font, 7.5);
        this.drawText(page, datos.testigo2_nombre || 'Testigo 2', 410, 750, font, 7.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Consentimiento_Informado_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarNotaEgreso(res: Response, datos: any, paciente: any) {
        return PDFGeneratorService.generarNotaEgreso(res, datos, paciente);
    }
    public static async generarLaboratorio(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('laboratorio.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarLaboratorio(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 36, 102, fontBold, 8);
        this.drawText(page, this.formatFecha(datos.fecha || new Date()), 480, 102, fontBold, 8.5);
        this.drawText(page, nombreComp, 36, 126, fontBold, 8.5);
        this.drawText(page, `${paciente.edad || '--'} años`, 410, 126, font, 8);
        if (esFem)
            this.drawText(page, 'X', 485, 126, fontBold, 8);
        if (esMasc)
            this.drawText(page, 'X', 530, 126, fontBold, 8);
        this.drawText(page, paciente.curp || 'NO ASIGNADA', 36, 150, font, 8);
        this.drawText(page, this.formatFecha(paciente.fecha_nacimiento), 204, 150, font, 8);
        this.drawText(page, datos.cama || 'CAMA-12', 354, 150, font, 8);
        this.drawText(page, paciente.expediente_clinico, 480, 150, fontBold, 8.5);
        this.drawText(page, 'X', 120, 172, fontBold, 8); // Hosp
        this.drawText(page, datos.especialidad_medica || 'Medicina General', 480, 172, font, 8);
        this.drawText(page, datos.medico_solicitante || paciente.medico_tratante || 'Dr(a). Solicitante', 36, 198, fontBold, 8);
        this.drawText(page, datos.medico_cedula || '--', 480, 198, font, 8);
        this.drawText(page, datos.diagnostico || 'En estudio', 36, 222, font, 7.5, 170);
        this.drawText(page, datos.medicamentos_observaciones || 'Sin observaciones', 230, 222, font, 7.5, 330);
        this.drawText(page, datos.medico_solicitante || 'Personal Médico Solicitante', 70, 750, fontBold, 7.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Solicitud_Laboratorio_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarGabinete(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('gabinete.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarGabinete(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 24, 105, fontBold, 8);
        this.drawText(page, this.formatFecha(datos.fecha || new Date()), 292, 105, font, 8);
        this.drawText(page, datos.hora || '11:00', 385, 105, font, 8);
        this.drawText(page, paciente.expediente_clinico, 455, 105, fontBold, 8.5);
        this.drawText(page, 'X', 205, 126, fontBold, 7.5); // Hospitalizacion
        this.drawText(page, datos.servicio || 'General', 292, 126, font, 8);
        this.drawText(page, datos.cama || 'N/A', 385, 126, font, 8);
        this.drawText(page, 'X', 465, 126, fontBold, 7.5); // 1a vez
        this.drawText(page, nombreComp, 24, 150, fontBold, 8.5);
        this.drawText(page, this.formatFecha(paciente.fecha_nacimiento), 205, 150, font, 8);
        this.drawText(page, `${paciente.edad || '--'} años`, 385, 150, font, 8);
        if (esFem)
            this.drawText(page, 'X', 470, 150, fontBold, 7.5);
        if (esMasc)
            this.drawText(page, 'X', 525, 150, fontBold, 7.5);
        this.drawText(page, datos.datos_clinicos || 'Sin antecedentes de relevancia para el estudio.', 24, 180, font, 7.5, 540);
        this.drawText(page, datos.diagnostico || 'En estudio diagnóstico.', 24, 245, font, 7.5, 540);
        this.drawText(page, datos.estudios_solicitados || 'Radiografía / Ultrasonido solicitado.', 24, 310, font, 7.5, 540);
        this.drawText(page, this.formatFecha(datos.fecha_proxima_consulta || ''), 35, 385, font, 8);
        this.drawText(page, datos.medico_solicitante || 'Dr(a). Solicitante', 160, 385, fontBold, 7.5);
        this.drawText(page, 'Vo. Bo. Trabajo Social / Derechos', 300, 385, font, 7.5);
        this.drawText(page, datos.observaciones || 'Urgente', 480, 385, font, 7.5);
        this.drawText(page, datos.interpretacion || 'PENDIENTE DE INTERPRETACIÓN POR IMAGENÓLOGO.', 24, 510, font, 7.5, 540);
        this.drawText(page, this.formatFecha(datos.fecha_interpretacion || new Date()), 55, 725, font, 7.5);
        this.drawText(page, datos.medico_interpreta || 'Personal Médico Radiólogo', 225, 755, fontBold, 7.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Solicitud_Gabinete_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarInterconsulta(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('interconsulta.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarInterconsulta(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 8, 38);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 26, 102, fontBold, 8);
        this.drawText(page, this.formatFecha(datos.fecha_solicitud || new Date()), 410, 102, font, 8);
        this.drawText(page, datos.hora_solicitud || '11:00', 525, 102, font, 8);
        this.drawText(page, nombreComp, 26, 126, fontBold, 8.5);
        this.drawText(page, paciente.expediente_clinico, 415, 126, fontBold, 8.5);
        this.drawText(page, datos.cama || 'N/A', 525, 126, font, 8);
        this.drawText(page, datos.servicio_solicitante || 'Medicina Interna', 26, 150, font, 8);
        this.drawText(page, datos.medico_solicitante || 'Dr(a). Solicitante', 315, 150, fontBold, 8);
        this.drawText(page, datos.motivo_interconsulta || 'Se solicita valoración diagnóstica y terapéutica integral.', 26, 178, font, 7.5, 540);
        this.drawText(page, datos.servicio_solicitado || 'Cirugía General', 26, 232, font, 8);
        this.drawText(page, datos.medico_receptor || 'Dr(a). Receptor', 315, 232, fontBold, 8);
        this.drawText(page, this.formatFecha(datos.fecha_recibido || new Date()), 410, 266, font, 8);
        this.drawText(page, datos.hora_recibido || '12:00', 525, 266, font, 8);
        this.drawText(page, datos.medico_solicitante || 'Dr(a). Solicitante', 110, 300, fontBold, 7.5);
        this.drawText(page, datos.medico_receptor || 'Dr(a). Receptor', 440, 300, fontBold, 7.5);
        const bytes = await doc.save();
        this.sendDoc(res, `Interconsulta_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarHCGeneral(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('hc_general.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarHCGeneral(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const p1 = doc.getPage(0);
        await this.dibujarHeaderLogos(doc, p1, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(p1, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 24, 105, fontBold, 8);
        this.drawText(p1, paciente.expediente_clinico, 450, 105, fontBold, 8.5);
        this.drawText(p1, this.formatFecha(datos.fecha_elaboracion || new Date()), 24, 131, font, 8);
        this.drawText(p1, datos.hora_elaboracion || '10:00', 255, 131, font, 8);
        this.drawText(p1, 'X', 425, 131, fontBold, 7.5); // Directo
        this.drawText(p1, nombreComp, 24, 172, fontBold, 8.5);
        this.drawText(p1, `${paciente.edad || '--'} años`, 385, 172, font, 8);
        if (esFem)
            this.drawText(p1, 'X', 440, 172, fontBold, 7.5);
        if (esMasc)
            this.drawText(p1, 'X', 495, 172, fontBold, 7.5);
        this.drawText(p1, this.formatFecha(paciente.fecha_nacimiento), 24, 198, font, 8);
        this.drawText(p1, paciente.ocupacion || 'Hogar / Empleado', 175, 198, font, 8);
        this.drawText(p1, paciente.es_indigena ? (paciente.lengua_indigena || 'Mazahua') : 'No especificado', 385, 198, font, 8);
        const dom = paciente.domicilio || `${paciente.domicilio_municipio || ''}, ${paciente.domicilio_entidad || ''}`.trim() || 'San Felipe del Progreso';
        this.drawText(p1, dom, 24, 224, font, 8, 340);
        this.drawText(p1, paciente.telefono || 'Sin teléfono', 385, 224, font, 8);
        this.drawText(p1, datos.antecedentes_heredofamiliares || 'Negados / Sin alteraciones relevantes reportadas.', 24, 308, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes_no_patologicos || 'Habitación con todos los servicios, higiene y alimentación adecuada.', 24, 352, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes_patologicos || 'Quirúrgicos, traumáticos, alérgicos y transfusionales negados.', 24, 396, font, 7.5, 540);
        this.drawText(p1, `Gesta: ${paciente.gesta || 0}, Para: ${paciente.para || 0}, Cesárea: ${paciente.cesarea || 0}, Aborto: ${paciente.aborto || 0}, FUM: ${paciente.fecha_ultima_menstruacion || '--'}`, 24, 455, font, 7.5, 540);
        this.drawText(p1, datos.padecimiento_actual || 'Refiere sintomatología de inicio súbito, motivo por el cual acude a valoración.', 24, 514, font, 7.5, 540);
        if (doc.getPageCount() > 1) {
            const p2 = doc.getPage(1);
            await this.dibujarHeaderLogos(doc, p2, 14, 44);
            const sv = datos.presion_arterial || `${datos.presion_arterial_sistolica || '--'}/${datos.presion_arterial_diastolica || '--'}`;
            this.drawText(p2, sv, 36, 136, fontBold, 8);
            this.drawText(p2, `${datos.temperatura || '--'} °C`, 126, 136, font, 8);
            this.drawText(p2, `${datos.frecuencia_cardiaca || '--'} lpm`, 216, 136, font, 8);
            this.drawText(p2, `${datos.frecuencia_respiratoria || '--'} rpm`, 306, 136, font, 8);
            this.drawText(p2, `${datos.peso || '--'} kg`, 396, 136, font, 8);
            this.drawText(p2, `${datos.talla || '--'} cm`, 486, 136, font, 8);
            this.drawText(p2, datos.habitus_exterior || 'Paciente consciente, orientado, buena coloración de tegumentos.', 24, 190, font, 7.5, 540);
            this.drawText(p2, datos.resultados_laboratorio || 'En espera de resultados complementarios.', 24, 440, font, 7.5, 540);
            this.drawText(p2, datos.diagnostico || 'Diagnóstico en estudio.', 24, 485, fontBold, 8, 540);
            this.drawText(p2, datos.tx_actual || 'Plan hospitalario y manejo de soporte en curso.', 24, 545, font, 7.5, 540);
            this.drawText(p2, datos.pronostico || 'Reservado a evolución clínica.', 24, 665, font, 7.5, 540);
            this.drawText(p2, datos.medico_nombre || paciente.medico_tratante || 'Personal Médico Tratante', 250, 715, fontBold, 8);
        }
        const bytes = await doc.save();
        this.sendDoc(res, `Historia_Clinica_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarHCPediatrica(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('hc_pediatrica.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarHCPediatrica(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const p1 = doc.getPage(0);
        await this.dibujarHeaderLogos(doc, p1, 10, 42);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(p1, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 36, 104, fontBold, 8);
        this.drawText(p1, paciente.expediente_clinico, 450, 104, fontBold, 8.5);
        this.drawText(p1, this.formatFecha(datos.fecha || new Date()), 36, 126, font, 8);
        this.drawText(p1, datos.hora || '10:00', 255, 126, font, 8);
        this.drawText(p1, 'X', 425, 126, fontBold, 7.5); // Indirecto
        this.drawText(p1, nombreComp, 36, 166, fontBold, 8.5);
        this.drawText(p1, `${paciente.edad || 0} años`, 385, 166, font, 8);
        if (esMasc)
            this.drawText(p1, 'X', 440, 166, fontBold, 7.5);
        if (esFem)
            this.drawText(p1, 'X', 495, 166, fontBold, 7.5);
        const dom = paciente.domicilio || `${paciente.domicilio_municipio || ''}, ${paciente.domicilio_entidad || ''}`.trim() || 'San Felipe del Progreso';
        this.drawText(p1, dom, 36, 190, font, 8, 340);
        this.drawText(p1, datos.ocupacion || 'Menor / Estudiante', 385, 190, font, 8);
        this.drawText(p1, paciente.tutor_nombre || 'Padre o Madre', 36, 214, font, 8);
        this.drawText(p1, paciente.tutor_parentesco || 'Madre', 385, 214, font, 8);
        this.drawText(p1, datos.antecedentes_heredofamiliares || 'Negados.', 36, 252, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes_no_patologicos || 'Higiene y alimentación acorde a edad.', 36, 290, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes_perinatales || 'Obtenido a término por vía vaginal, lloró y respiró al nacer.', 36, 328, font, 7.5, 540);
        this.drawText(p1, datos.alimentacion || 'Seno materno y ablactación adecuada.', 36, 380, font, 7.5, 540);
        this.drawText(p1, datos.inmunizaciones || 'Esquema de vacunación completo para edad.', 36, 420, font, 7.5, 540);
        this.drawText(p1, datos.desarrollo_psicomotor || 'Desarrollo adecuado acorde a grupo etario.', 36, 460, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes_patologicos || 'Sin patologías crónicas previas.', 36, 500, font, 7.5, 540);
        this.drawText(p1, datos.padecimiento_actual || 'Cuadro clínico actual bajo manejo médico.', 36, 545, font, 7.5, 540);
        if (doc.getPageCount() > 1) {
            const p2 = doc.getPage(1);
            await this.dibujarHeaderLogos(doc, p2, 10, 42);
            this.drawText(p2, datos.presion_arterial || '--', 36, 136, fontBold, 8);
            this.drawText(p2, `${datos.temperatura || '--'} °C`, 126, 136, font, 8);
            this.drawText(p2, `${datos.frecuencia_cardiaca || '--'} lpm`, 216, 136, font, 8);
            this.drawText(p2, `${datos.frecuencia_respiratoria || '--'} rpm`, 306, 136, font, 8);
            this.drawText(p2, `${datos.peso || '--'} kg`, 396, 136, font, 8);
            this.drawText(p2, `${datos.talla || '--'} cm`, 486, 136, font, 8);
            this.drawText(p2, datos.habitus_exterior_neurologico || 'Paciente pediátrico reactivo, sin facies característica.', 36, 190, font, 7.5, 540);
            this.drawText(p2, datos.resultados_laboratorio || 'Sin alteraciones en paraclínicos.', 36, 425, font, 7.5, 540);
            this.drawText(p2, datos.diagnosticos || 'Control y vigilancia pediátrica.', 36, 470, fontBold, 8, 540);
            this.drawText(p2, datos.terapeutica_empleada || 'Manejo ambulatorio / hospitalario según indicación.', 36, 515, font, 7.5, 540);
            this.drawText(p2, datos.pronostico || 'Bueno para la vida y la función.', 36, 560, font, 7.5, 540);
            this.drawText(p2, datos.medico_nombre || 'PERSONAL MÉDICO PEDIATRA', 250, 715, fontBold, 8);
        }
        const bytes = await doc.save();
        this.sendDoc(res, `HC_Pediatrica_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarConsultaUrgencias(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('consulta_urgencias.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarConsultaUrgencias(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const p1 = doc.getPage(0);
        await this.dibujarHeaderLogos(doc, p1, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(p1, datos.folio || 'URG-001', 400, 102, fontBold, 8.5);
        this.drawText(p1, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 24, 122, fontBold, 8);
        this.drawText(p1, paciente.expediente_clinico, 440, 122, fontBold, 8.5);
        this.drawText(p1, this.formatFecha(datos.fecha_registro || new Date()), 24, 148, font, 8);
        this.drawText(p1, datos.hora_registro || '12:00', 215, 148, font, 8);
        this.drawText(p1, datos.codigo_triage || 'Urgencia Calificada', 405, 148, fontBold, 8);
        this.drawText(p1, nombreComp, 24, 192, fontBold, 8.5);
        this.drawText(p1, paciente.estado_civil || 'Soltera(o)', 335, 192, font, 8);
        if (esMasc)
            this.drawText(p1, 'X', 445, 192, fontBold, 7.5);
        if (esFem)
            this.drawText(p1, 'X', 505, 192, fontBold, 7.5);
        this.drawText(p1, this.formatFecha(paciente.fecha_nacimiento), 24, 218, font, 8);
        this.drawText(p1, `${paciente.edad || '--'} años`, 205, 218, font, 8);
        this.drawText(p1, paciente.ocupacion || 'Hogar', 275, 218, font, 8);
        this.drawText(p1, paciente.domicilio_municipio || 'San Felipe del Progreso', 24, 242, font, 8);
        this.drawText(p1, 'X', 390, 242, fontBold, 7.5); // Urgencia si
        this.drawText(p1, paciente.contacto_emergencia_nombre || 'Familiar', 24, 268, font, 8);
        this.drawText(p1, paciente.contacto_emergencia_parentesco || 'Familiar', 350, 268, font, 8);
        const dom = paciente.domicilio || `${paciente.domicilio_municipio || ''}, ${paciente.domicilio_entidad || ''}`.trim() || 'San Felipe del Progreso';
        this.drawText(p1, dom, 24, 292, font, 8, 320);
        this.drawText(p1, paciente.telefono || 'Sin teléfono', 350, 292, font, 8);
        this.drawText(p1, this.formatFecha(new Date()), 24, 318, font, 8);
        this.drawText(p1, datos.ta || datos.presion_arterial || '120/80', 36, 360, fontBold, 8);
        this.drawText(p1, `${datos.temp || datos.temperatura || '36.5'} °C`, 126, 360, font, 8);
        this.drawText(p1, `${datos.fr || datos.frecuencia_respiratoria || '18'} rpm`, 216, 360, font, 8);
        this.drawText(p1, `${datos.fc || datos.frecuencia_cardiaca || '75'} lpm`, 306, 360, font, 8);
        this.drawText(p1, `${datos.peso || '--'} kg`, 396, 360, font, 8);
        this.drawText(p1, `${datos.talla || '--'} cm`, 486, 360, font, 8);
        this.drawText(p1, datos.motivo_consulta || 'Dolor abdominal agudo / malestar general.', 24, 400, font, 7.5, 540);
        this.drawText(p1, datos.antecedentes || paciente.antecedentes_patologicos || 'Sin antecedentes quirúrgicos ni alérgicos.', 24, 480, font, 7.5, 540);
        this.drawText(p1, datos.padecimiento_actual || 'Inicia padecimiento horas previas a ingreso hospitalario.', 24, 560, font, 7.5, 540);
        if (doc.getPageCount() > 1) {
            const p2 = doc.getPage(1);
            this.drawText(p2, datos.exploracion_fisica || 'Paciente orientado, cardiopulmonar sin compromiso, abdomen con dolor a la palpación.', 24, 70, font, 7.5, 540);
            this.drawText(p2, datos.diagnosticos_presuncionales || datos.diagnostico || 'Dolor abdominal en estudio.', 24, 210, fontBold, 8, 540);
            this.drawText(p2, datos.analisis_pronostico || 'Pronóstico reservado a evolución.', 24, 310, font, 7.5, 540);
            this.drawText(p2, datos.tratamiento_plan || 'Ayuno, hidratación parenteral, analgésico y vigilancia estrecha.', 24, 410, font, 7.5, 540);
            this.drawText(p2, datos.observaciones_estudios || 'En observación de urgencias.', 24, 520, font, 7.5, 540);
            this.drawText(p2, datos.familiar_nombre || paciente.contacto_emergencia_nombre || nombreComp, 60, 715, fontBold, 7.5);
            this.drawText(p2, datos.medico_nombre || 'Personal Médico de Urgencias', 350, 715, fontBold, 7.5);
        }
        const bytes = await doc.save();
        this.sendDoc(res, `Consulta_Urgencias_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarIndicaciones(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('indicaciones.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarIndicaciones(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const page = doc.getPage(0);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        await this.dibujarHeaderLogos(doc, page, 14, 50);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        this.drawText(page, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 36, 126, fontBold, 8);
        this.drawText(page, paciente.expediente_clinico, 400, 126, fontBold, 8.5);
        this.drawText(page, nombreComp, 36, 150, fontBold, 8.5);
        this.drawText(page, `${paciente.edad || '--'}`, 370, 150, font, 8);
        if (esMasc)
            this.drawText(page, 'X', 470, 150, fontBold, 7.5);
        if (esFem)
            this.drawText(page, 'X', 520, 150, fontBold, 7.5);
        this.drawText(page, datos.servicio || 'Hospitalización', 36, 172, font, 8);
        this.drawText(page, this.formatFecha(datos.fecha || new Date()), 340, 172, font, 8);
        this.drawText(page, datos.hora || '10:00', 470, 172, font, 8);
        this.drawText(page, datos.presion_arterial || '120/80', 40, 202, fontBold, 7.5);
        this.drawText(page, datos.temperatura ? `${datos.temperatura} °C` : '36.5 °C', 130, 202, font, 7.5);
        this.drawText(page, datos.frecuencia_cardiaca ? `${datos.frecuencia_cardiaca} lpm` : '75 lpm', 220, 202, font, 7.5);
        this.drawText(page, datos.frecuencia_respiratoria ? `${datos.frecuencia_respiratoria} rpm` : '18 rpm', 310, 202, font, 7.5);
        this.drawText(page, datos.peso ? `${datos.peso} kg` : '--', 400, 202, font, 7.5);
        this.drawText(page, datos.talla ? `${datos.talla} cm` : '--', 490, 202, font, 7.5);
        const ordenes = Array.isArray(datos.ordenes) ? datos.ordenes : [];
        let yRow = 245;
        for (const ord of ordenes) {
            if (yRow > 710)
                break;
            this.drawText(page, this.formatFecha(ord.fecha || new Date()), 38, yRow, font, 7);
            this.drawText(page, ord.hora ? String(ord.hora).substring(0, 5) : '10:00', 95, yRow, font, 7);
            this.drawText(page, ord.indicacion || '', 150, yRow, fontBold, 7.5, 300);
            this.drawText(page, `${ord.medico_nombre || 'Médico'}\nCéd. ${ord.medico_cedula || '--'}`, 460, yRow, font, 6.5);
            yRow += 32;
        }
        const bytes = await doc.save();
        this.sendDoc(res, `Indicaciones_Medicas_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarNotasEvolucion(res: Response, notas: any[], paciente: any) {
        const tPath = this.getTemplatePath('notas_evolucion.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarNotasEvolucion(res, notas, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        const esFem = String(paciente.sexo).toUpperCase().startsWith('F') || String(paciente.sexo).toUpperCase().startsWith('M');
        const esMasc = String(paciente.sexo).toUpperCase().startsWith('H') || String(paciente.sexo).toUpperCase().startsWith('MASC');
        const p0 = doc.getPage(0);
        await this.dibujarHeaderLogos(doc, p0, 14, 44);
        this.drawText(p0, 'Hospital General San Felipe del Progreso', 26, 126, fontBold, 8);
        this.drawText(p0, paciente.expediente_clinico, 365, 126, fontBold, 8.5);
        this.drawText(p0, nombreComp, 26, 150, fontBold, 8.5);
        this.drawText(p0, this.formatFecha(paciente.fecha_nacimiento), 250, 150, font, 8);
        this.drawText(p0, `${paciente.edad || '--'} años`, 365, 150, font, 8);
        if (esFem)
            this.drawText(p0, 'X', 440, 150, fontBold, 7.5);
        if (esMasc)
            this.drawText(p0, 'X', 505, 150, fontBold, 7.5);
        const primeraNota = (notas && notas[0]) || {};
        this.drawText(p0, primeraNota.presion_arterial || '120/80', 36, 185, fontBold, 8);
        this.drawText(p0, `${primeraNota.temperatura || '36.5'} °C`, 126, 185, font, 8);
        this.drawText(p0, `${primeraNota.frecuencia_cardiaca || '75'} lpm`, 216, 185, font, 8);
        this.drawText(p0, `${primeraNota.frecuencia_respiratoria || '18'} rpm`, 306, 185, font, 8);
        this.drawText(p0, `${primeraNota.peso || '--'} kg`, 396, 185, font, 8);
        this.drawText(p0, `${primeraNota.talla || '--'} cm`, 486, 185, font, 8);
        const prepararPaginaContinuacion = async (pg: any) => {
            await this.dibujarHeaderLogos(doc, pg, 14, 44);
            this.drawText(pg, 'Hospital General San Felipe del Progreso', 26, 70, fontBold, 8);
            this.drawText(pg, `Exp: ${paciente.expediente_clinico}`, 365, 70, fontBold, 8.5);
            this.drawText(pg, `Paciente: ${nombreComp}`, 26, 84, fontBold, 8);
            this.drawText(pg, `Edad: ${paciente.edad || '--'} años   Sexo: ${paciente.sexo || '--'}`, 365, 84, font, 8);
        };
        let currentPageIndex = 0;
        let curPage = p0;
        let curY = 245;
        const listaNotas = Array.isArray(notas) && notas.length > 0 ? notas : [{ evolucion: 'Paciente en evolución clínica.' }];
        for (const n of listaNotas) {
            const maxY = currentPageIndex === 0 ? 690 : 700;
            if (curY > maxY) {
                currentPageIndex++;
                if (currentPageIndex < doc.getPageCount()) {
                    curPage = doc.getPage(currentPageIndex);
                }
                else {
                    const [extraPage] = await doc.copyPages(doc, [1]);
                    doc.addPage(extraPage);
                    curPage = doc.getPage(currentPageIndex);
                }
                await prepararPaginaContinuacion(curPage);
                curY = 152;
            }
            const fHora = `${this.formatFecha(n.fecha || new Date())} ${n.hora || ''}`;
            const txt = [
                n.subjetivo ? `S: ${n.subjetivo}` : '',
                n.objetivo ? `O: ${n.objetivo}` : '',
                n.analisis ? `A: ${n.analisis}` : '',
                n.plan ? `P: ${n.plan}` : '',
                n.nota_evolucion_texto || n.evolucion || ''
            ].filter(Boolean).join('\n');
            const firma = (n.medico_nombre ? `\nDr(a). ${n.medico_nombre} | Céd. ${n.medico_cedula || '--'}` : '');
            const fullText = txt + firma;
            this.drawText(curPage, fHora, 38, curY, fontBold, 7.5);
            this.drawText(curPage, fullText, 125, curY, font, 7.5, 420);
            const linesCount = fullText.split('\n').length;
            curY += Math.max(linesCount * 12 + 10, 38);
        }
        if (currentPageIndex === 0 && doc.getPageCount() > 1) {
            doc.removePage(1);
        }
        const totalPages = doc.getPageCount();
        for (let p = 0; p < totalPages; p++) {
            const pg = doc.getPage(p);
            this.drawText(pg, String(p + 1), 420, 94, fontBold, 8);
            this.drawText(pg, String(totalPages), 505, 94, fontBold, 8);
        }
        const bytes = await doc.save();
        this.sendDoc(res, `Notas_Evolucion_${paciente.expediente_clinico}`, bytes);
    }
    public static async generarPartograma(res: Response, datos: any, paciente: any) {
        const tPath = this.getTemplatePath('partograma.template.pdf');
        if (!tPath)
            return PDFGeneratorService.generarPartograma(res, datos, paciente);
        const doc = await PDFDocument.load(fs.readFileSync(tPath));
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
        const p1 = doc.getPage(0);
        await this.dibujarHeaderLogos(doc, p1, 14, 44);
        const nombreComp = `${paciente.apellido_paterno || ''} ${paciente.apellido_materno || ''} ${paciente.nombre || ''}`.replace(/\s+/g, ' ').trim();
        this.drawText(p1, datos.unidad_medica || 'Hospital General San Felipe del Progreso', 35, 114, fontBold, 8);
        this.drawText(p1, this.formatFecha(datos.fecha || new Date()), 435, 114, font, 8);
        this.drawText(p1, datos.hora || '12:00', 510, 114, font, 8);
        this.drawText(p1, nombreComp, 35, 138, fontBold, 8.5);
        this.drawText(p1, paciente.expediente_clinico, 435, 138, fontBold, 8.5);
        this.drawText(p1, `${paciente.edad || '--'}`, 35, 162, font, 8);
        this.drawText(p1, `${datos.gesta || paciente.gesta || 1}`, 145, 162, font, 8);
        this.drawText(p1, `${datos.para || paciente.para || 0}`, 200, 162, font, 8);
        this.drawText(p1, `${datos.cesareas || paciente.cesarea || 0}`, 255, 162, font, 8);
        this.drawText(p1, `${datos.abortos || paciente.aborto || 0}`, 365, 162, font, 8);
        this.drawText(p1, `${datos.hijos_vivos || 1}`, 475, 162, font, 8);
        this.drawText(p1, datos.fecha_ultimo_parto || '--', 35, 186, font, 7.5);
        this.drawText(p1, datos.fecha_ultima_menstruacion || '--', 170, 186, font, 7.5);
        this.drawText(p1, datos.fecha_probable_parto || '--', 300, 186, font, 7.5);
        this.drawText(p1, `${datos.semanas_gestacion || '--'}`, 425, 186, font, 8);
        this.drawText(p1, 'X', 48, 215, fontBold, 7.5); // Control prenatal si
        this.drawText(p1, `${datos.num_consultas || 5}`, 155, 215, font, 8);
        this.drawText(p1, datos.donde_control || 'C.S. San Felipe', 255, 215, font, 8);
        this.drawText(p1, datos.complicaciones_embarazo || 'Negadas', 35, 248, font, 7.5);
        this.drawText(p1, datos.tratamiento_administrado || 'Ácido fólico, fumarato ferroso', 35, 290, font, 7.5);
        this.drawText(p1, datos.ta || '110/70 mmHg', 35, 410, fontBold, 8);
        this.drawText(p1, `${datos.temp || '36.5'} °C`, 175, 410, font, 8);
        this.drawText(p1, `${datos.fr || '20'} rpm`, 315, 410, font, 8);
        this.drawText(p1, `${datos.fc || '80'} lpm`, 450, 410, font, 8);
        this.drawText(p1, datos.impresion_diagnostica || 'Trabajo de parto fase activa', 35, 535, fontBold, 7.5, 120);
        this.drawText(p1, datos.indicaciones_medicas || 'Vigilancia estrecha de FCF y dinámica uterina.', 35, 580, font, 7.5, 120);
        this.drawText(p1, datos.medico_responsable || 'DR(A). GINECO-OBSTETRA', 250, 755, fontBold, 8);
        const bytes = await doc.save();
        this.sendDoc(res, `Partograma_${paciente.expediente_clinico}`, bytes);
    }

  private static drawAt(
    page: PDFPage,
    text: any,
    x: number,
    y: number,
    font: PDFFont,
    size = 6.5,
    maxWidth?: number
  ) {
    if (text === undefined || text === null || text === '') return;
    let str = String(text);
    if (maxWidth) {
      while (str.length > 2 && font.widthOfTextAtSize(str, size) > maxWidth) {
        str = str.slice(0, -1);
      }
    }
    page.drawText(str, {
      x,
      y,
      size,
      font,
      color: rgb(0, 0, 0),
    });
  }

  private static parseFechaParts(val: any): { dd: string; mm: string; yyyy: string } {
    if (!val) return { dd: '', mm: '', yyyy: '' };
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
      const parts = val.substring(0, 10).split('-');
      return { dd: parts[2], mm: parts[1], yyyy: parts[0] };
    }
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return { dd: '', mm: '', yyyy: '' };
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const yyyy = String(d.getUTCFullYear());
      return { dd, mm, yyyy };
    } catch {
      return { dd: '', mm: '', yyyy: '' };
    }
  }

  private static parseHoraParts(val: any): { hh: string; mm: string } {
    if (!val) return { hh: '', mm: '' };
    if (typeof val === 'string') {
      const m = val.match(/(\d{1,2}):(\d{2})/);
      if (m) return { hh: m[1].padStart(2, '0'), mm: m[2] };
    }
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return { hh: '', mm: '' };
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return { hh, mm };
    } catch {
      return { hh: '', mm: '' };
    }
  }

  private static splitNombre(nombreCompleto: string): { nombres: string; primerApellido: string; segundoApellido: string } {
    if (!nombreCompleto) return { nombres: '', primerApellido: '', segundoApellido: '' };
    const clean = nombreCompleto.replace(/^(DR\.|DRA\.|DR |DRA |MED\.|LIC\.)\s*/i, '').trim();
    const parts = clean.split(/\s+/);
    if (parts.length === 1) {
      return { nombres: parts[0], primerApellido: '', segundoApellido: '' };
    } else if (parts.length === 2) {
      return { nombres: parts[0], primerApellido: parts[1], segundoApellido: '' };
    } else if (parts.length === 3) {
      return { nombres: parts[0], primerApellido: parts[1], segundoApellido: parts[2] };
    } else {
      const segundoApellido = parts.pop() || '';
      const primerApellido = parts.pop() || '';
      const nombres = parts.join(' ');
      return { nombres, primerApellido, segundoApellido };
    }
  }

  /**
   * Dibuja cada carácter centrado matemáticamente dentro de su casilla (borde izquierdo `boxStartX`, ancho `cellW`).
   * Si `alignRight` es true, alinea el texto hacia las casillas de la derecha (ideal para Edad en 3 casillas: " 38").
   */
  private static drawBoxesCentered(
    page: PDFPage,
    text: any,
    boxStartX: number,
    y: number,
    cellW: number,
    font: PDFFont,
    size = 6.5,
    maxChars = 18,
    alignRight = false
  ) {
    if (text === undefined || text === null || text === '') return;
    let str = String(text).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, maxChars);
    if (!str) return;
    if (alignRight && str.length < maxChars) {
      str = str.padStart(maxChars, ' ');
    }
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === ' ') continue;
      const chW = font.widthOfTextAtSize(ch, size);
      const cx = boxStartX + i * cellW + (cellW - chW) / 2;
      page.drawText(ch, {
        x: cx,
        y,
        size,
        font,
        color: rgb(0, 0, 0),
      });
    }
  }

  /**
   * Dibuja una 'X' centrada matemáticamente dentro de una casilla con origen (boxX, boxY) y tamaño (boxW x boxH).
   */
  private static drawXInBox(
    page: PDFPage,
    boxX: number,
    boxY: number,
    boxW: number,
    boxH: number,
    fontBold: PDFFont,
    size = 7.5
  ) {
    const xW = fontBold.widthOfTextAtSize('X', size);
    const cx = boxX + (boxW - xW) / 2;
    const cy = boxY + (boxH - size * 0.72) / 2;
    page.drawText('X', {
      x: cx,
      y: cy,
      size,
      font: fontBold,
      color: rgb(0, 0, 0),
    });
  }

  private static parseFechaPartsMx(val: any): { dd: string; mm: string; yyyy: string } {
    if (!val) return { dd: '', mm: '', yyyy: '' };
    if (typeof val === 'string') {
      // Si es fecha pura (YYYY-MM-DD) o datetime-local sin zona horaria (YYYY-MM-DDTHH:mm), usarla literal
      const naive = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(val.trim());
      if (naive) {
        return { dd: naive[3], mm: naive[2], yyyy: naive[1] };
      }
    }
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return { dd: '', mm: '', yyyy: '' };
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Mexico_City',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
      const parts = fmt.formatToParts(d);
      const dd = parts.find((p) => p.type === 'day')?.value || '';
      const mm = parts.find((p) => p.type === 'month')?.value || '';
      const yyyy = parts.find((p) => p.type === 'year')?.value || '';
      return { dd, mm, yyyy };
    } catch {
      return this.parseFechaParts(val);
    }
  }

  private static parseHoraPartsMx(val: any): { hh: string; mm: string } {
    if (!val) return { hh: '', mm: '' };
    if (typeof val === 'string') {
      const clean = val.trim();
      // Hora pura HH:MM o datetime-local sin sufijo Z/offset
      const horaPura = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(clean);
      if (horaPura) return { hh: horaPura[1].padStart(2, '0'), mm: horaPura[2] };
      const naiveDt = /^\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})(?::\d{2})?$/.exec(clean);
      if (naiveDt) return { hh: naiveDt[1], mm: naiveDt[2] };
    }
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return { hh: '', mm: '' };
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'America/Mexico_City',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      const parts = fmt.formatToParts(d);
      const hh = (parts.find((p) => p.type === 'hour')?.value || '').replace('24', '00');
      const mm = parts.find((p) => p.type === 'minute')?.value || '';
      return { hh, mm };
    } catch {
      return this.parseHoraParts(val);
    }
  }

  public static async generarSINBA16(res: Response, datos: any, paciente: any): Promise<void> {
    const tPath = this.getTemplatePath('sinba16.template.pdf');
    if (!tPath) {
      throw new Error('Plantilla oficial sinba16.template.pdf no encontrada en el servidor');
    }

    const doc = await PDFDocument.load(fs.readFileSync(tPath));
    const page = doc.getPage(0);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

    // 0. CLUES EN VECTOR NÍTIDO (reemplaza el recorte borroso incrustado en sinba16.template.pdf)
    const cluesRaw = String(datos.clues || '').trim().toUpperCase();
    const cluesClean = (!cluesRaw || cluesRaw === 'MCSSA004921')
      ? 'MCIMB004694'
      : cluesRaw.replace(/[^A-Z0-9]/g, '').slice(0, 11).padEnd(11, ' ');
    page.drawRectangle({
      x: 48.0,
      y: 933.2,
      width: 152.0,
      height: 15.2,
      color: rgb(1, 1, 1),
    });
    page.drawText('CLUES:', {
      x: 50.5,
      y: 936.5,
      size: 6.5,
      font: fontBold,
      color: rgb(0, 0, 0),
    });
    const drawCluesComb = (startX: number, count: number, textSlice: string) => {
      const cw = 8.8;
      const baseY = 934.0;
      const topY = 944.5;
      const stroke = rgb(0.15, 0.15, 0.15);
      // Línea inferior continua del peine
      page.drawLine({
        start: { x: startX, y: baseY },
        end: { x: startX + count * cw, y: baseY },
        thickness: 0.65,
        color: stroke,
      });
      // Barras verticales del peine
      for (let i = 0; i <= count; i++) {
        const vx = startX + i * cw;
        page.drawLine({
          start: { x: vx, y: baseY },
          end: { x: vx, y: topY },
          thickness: 0.65,
          color: stroke,
        });
      }
      // Caracteres centrados en cada casilla
      for (let i = 0; i < count; i++) {
        const ch = (textSlice[i] || '').trim();
        if (!ch) continue;
        const tw = fontBold.widthOfTextAtSize(ch, 7.5);
        page.drawText(ch, {
          x: startX + i * cw + (cw - tw) / 2,
          y: 936.7,
          size: 7.5,
          font: fontBold,
          color: rgb(0, 0, 0),
        });
      }
    };
    drawCluesComb(79.8, 2, cluesClean.slice(0, 2));   // Edo (MC)
    drawCluesComb(103.2, 3, cluesClean.slice(2, 5));  // Institución (IMB)
    drawCluesComb(135.4, 5, cluesClean.slice(5, 10)); // Consecutivo (00469)
    drawCluesComb(185.8, 1, cluesClean.slice(10, 11));// Ver (4)

    // 1. FOLIO (peine de 8 casillas x=495.6..560.9, y=931.7..942.4)
    const folioRaw = String(datos.folio || paciente.expediente_clinico || '').trim();
    if (folioRaw) {
      if (/^[A-Z0-9]{1,8}$/i.test(folioRaw)) {
        this.drawBoxesCentered(page, folioRaw.toUpperCase(), 495.6, 934.6, 8.16, fontBold, 7.0, 8, true);
      } else {
        // Centrar texto limpio dentro del recuadro del folio (ej. 2026-00001 o folio personalizado)
        const tw = fontBold.widthOfTextAtSize(folioRaw, 7.2);
        const fx = 495.6 + Math.max(2, (65.3 - tw) / 2);
        this.drawAt(page, folioRaw, fx, 934.8, fontBold, 7.2, 64);
      }
    }

    // 2. NOMBRE DEL PACIENTE (línea base y=908.0; etiquetas abajo: Nombre(s), Primer Apellido, Segundo Apellido)
    this.drawAt(page, (paciente.nombre || '').toUpperCase(), 92.0, 910.6, fontBold, 7.5, 162);
    this.drawAt(page, (paciente.apellido_paterno || '').toUpperCase(), 262.0, 910.6, fontBold, 7.5, 145);
    this.drawAt(page, (paciente.apellido_materno || '').toUpperCase(), 412.0, 910.6, fontBold, 7.5, 148);

    // 3. C.U.R.P. (18 casillas x=79.88..226.62), FECHA DE NACIMIENTO, ENTIDAD O PAÍS DE NACIMIENTO
    if (paciente.curp) {
      this.drawBoxesCentered(page, paciente.curp, 79.88, 876.2, 8.15, fontBold, 6.5, 18);
    }
    const dob = this.parseFechaParts(paciente.fecha_nacimiento);
    this.drawBoxesCentered(page, dob.dd, 300.2, 876.2, 8.25, fontBold, 6.5, 2);
    this.drawBoxesCentered(page, dob.mm, 324.7, 876.2, 8.25, fontBold, 6.5, 2);
    this.drawBoxesCentered(page, dob.yyyy, 349.0, 876.2, 8.18, fontBold, 6.5, 4);
    const entidadNac = String(paciente.entidad_nacimiento || paciente.pais_nacimiento || paciente.lugar_nacimiento || '').trim().toUpperCase();
    if (entidadNac) {
      this.drawAt(page, entidadNac, 460.0, 877.0, fontBold, 6.5, 102);
    }

    // 4. EDAD CUMPLIDA & SEXO (casillas exactas medidas sobre la plantilla)
    const edadNum = typeof paciente.edad === 'number' ? paciente.edad : parseInt(paciente.edad || '0', 10);
    if (!isNaN(edadNum) && edadNum >= 1) {
      // Años (1 año y más): 3 casillas exactas x=373.12..397.88 (alineado a la derecha)
      this.drawBoxesCentered(page, String(edadNum), 373.12, 856.2, 8.25, fontBold, 6.5, 3, true);
    } else if (paciente.edad_meses && Number(paciente.edad_meses) > 0) {
      // Meses: 2 casillas x=283.8..300.5
      this.drawBoxesCentered(page, String(paciente.edad_meses).padStart(2, '0'), 283.8, 856.2, 8.30, fontBold, 6.5, 2);
    } else if (paciente.edad_dias !== undefined && paciente.edad_dias !== null && Number(paciente.edad_dias) >= 1) {
      // Días: 2 casillas x=194.0..210.6
      this.drawBoxesCentered(page, String(paciente.edad_dias).padStart(2, '0'), 194.0, 856.2, 8.30, fontBold, 6.5, 2);
    } else if (paciente.fecha_nacimiento) {
      // Horas (< 24 hrs): 2 casillas x=104.3..121.0
      this.drawBoxesCentered(page, '01', 104.3, 856.2, 8.30, fontBold, 6.5, 2);
    }

    // SEXO: En la BD 'M' = Masculino (1 Hombre), 'F' = Femenino (2 Mujer)
    const sexoNorm = String(paciente.sexo || '').trim().toUpperCase();
    const esHombre = sexoNorm === 'M' || sexoNorm === 'H' || sexoNorm.startsWith('MASC') || sexoNorm.startsWith('HOMBRE');
    const esMujer = sexoNorm === 'F' || sexoNorm.startsWith('FEM') || sexoNorm.startsWith('MUJ');
    const esInter = sexoNorm.includes('INTER');
    if (esHombre) {
      this.drawXInBox(page, 463.0, 853.3, 8.6, 10.9, fontBold);
    } else if (esMujer) {
      this.drawXInBox(page, 495.6, 853.3, 8.5, 10.9, fontBold);
    } else if (esInter) {
      this.drawXInBox(page, 528.2, 853.3, 8.6, 10.9, fontBold);
    }

    // 5. AFILIACIÓN A LOS SERVICIOS DE SALUD (rects exactos y=837.7..848.6)
    const afil = String(paciente.afiliacion || datos.afiliacion || '').toLowerCase();
    if (afil.includes('no espec')) this.drawXInBox(page, 145.1, 837.7, 8.5, 10.8, fontBold);
    else if (afil.includes('ningun')) this.drawXInBox(page, 194.0, 837.7, 8.6, 10.8, fontBold);
    else if (afil.includes('issste')) this.drawXInBox(page, 259.2, 837.7, 8.5, 10.8, fontBold);
    else if (afil.includes('pemex')) this.drawXInBox(page, 291.7, 837.7, 8.7, 10.8, fontBold);
    else if (afil.includes('sedena')) this.drawXInBox(page, 324.5, 837.7, 8.5, 10.8, fontBold);
    else if (afil.includes('semar')) this.drawXInBox(page, 356.9, 837.6, 8.6, 10.9, fontBold);
    else if (afil.includes('imss bienestar') || afil.includes('opd') || afil.includes('bienestar')) this.drawXInBox(page, 463.0, 837.7, 8.6, 10.9, fontBold);
    else if (afil.includes('imss')) this.drawXInBox(page, 226.8, 837.7, 8.2, 10.8, fontBold);
    else if (afil.includes('issfam')) this.drawXInBox(page, 422.2, 837.7, 8.6, 10.9, fontBold);
    else if (afil.includes('otra')) this.drawXInBox(page, 389.5, 837.6, 8.5, 10.9, fontBold);
    else if (afil.includes('ignora')) this.drawXInBox(page, 529.0, 837.7, 8.6, 10.9, fontBold);
    else this.drawXInBox(page, 463.0, 837.7, 8.6, 10.9, fontBold);

    // GRATUIDAD & NÚM. AFILIACIÓN (18 casillas x=226.62..373.38, y=822.8..833.6)
    const grat = datos.gratuidad !== undefined ? datos.gratuidad : paciente.gratuidad;
    if (grat !== false) {
      this.drawXInBox(page, 88.0, 822.8, 8.5, 10.8, fontBold);
    } else {
      this.drawXInBox(page, 113.0, 822.8, 8.5, 10.8, fontBold);
    }
    const numAfil = paciente.num_afiliacion || datos.num_afiliacion || '';
    if (numAfil) {
      this.drawBoxesCentered(page, numAfil, 226.62, 825.5, 8.15, fontBold, 6.5, 18);
    }

    // 6. DOMICILIO (sobre las líneas exactas de la plantilla, sin inventar valores ficticios)
    const domEnt = String(paciente.domicilio_entidad || paciente.domicilio_pais || '').trim().toUpperCase();
    const domMun = String(paciente.domicilio_municipio || '').trim().toUpperCase();
    const domLoc = String(paciente.domicilio_localidad || '').trim().toUpperCase();
    const domCp = String(paciente.domicilio_cp || '').trim();
    const domTipoVial = String(paciente.domicilio_tipo_vialidad || '').trim().toUpperCase();
    const domRaw = String(paciente.domicilio || '').replace(/^[,\s]+|[,\s]+$/g, '').trim();
    const domVial = String(paciente.domicilio_nombre_vialidad || (domRaw ? domRaw.split(/[,#]/)[0] : '')).trim().toUpperCase();
    const domNumExt = String(paciente.domicilio_num_exterior || '').trim().toUpperCase();
    const domNumInt = String(paciente.domicilio_num_interior || '').trim().toUpperCase();
    const domTipoAsent = String(paciente.domicilio_tipo_asentamiento || '').trim().toUpperCase();
    const domNomAsent = String(paciente.domicilio_nombre_asentamiento || '').trim().toUpperCase();

    if (domEnt) this.drawAt(page, domEnt, 156.0, 809.8, font, 6.5, 138);
    if (domMun) this.drawAt(page, domMun, 400.0, 809.8, font, 6.5, 124);
    if (domLoc) this.drawAt(page, domLoc, 112.0, 796.6, font, 6.5, 150);
    // CÓDIGO POSTAL: 5 casillas exactas x=357.12..397.75
    if (domCp) this.drawBoxesCentered(page, domCp, 357.12, 796.2, 8.13, fontBold, 6.5, 5);
    if (domTipoVial) this.drawAt(page, domTipoVial, 454.0, 796.6, font, 6.5, 105);
    if (domVial) this.drawAt(page, domVial, 156.0, 784.0, font, 6.5, 126);
    // NÚM. EXT. (línea x=316.6..340.6) y NÚM. INT. (línea x=373.8..397.2)
    if (domNumExt) this.drawAt(page, domNumExt, 318.0, 784.0, font, 6.3, 22);
    if (domNumInt) this.drawAt(page, domNumInt, 375.5, 784.0, font, 6.3, 22);
    if (domTipoAsent) this.drawAt(page, domTipoAsent, 462.0, 784.0, font, 6.5, 98);
    if (domNomAsent) this.drawAt(page, domNomAsent, 156.0, 771.6, font, 6.5, 240);
    // TELÉFONO: 10 casillas exactas x=438.62..520.12
    if (paciente.telefono) {
      this.drawBoxesCentered(page, paciente.telefono, 438.62, 771.5, 8.15, fontBold, 6.5, 10);
    }

    // 7. GRUPOS PRIORITARIOS (rects exactos medidos en plantilla)
    if (paciente.es_indigena) this.drawXInBox(page, 136.9, 755.3, 8.7, 6.7, fontBold, 6.5);
    else this.drawXInBox(page, 169.6, 755.3, 8.5, 6.7, fontBold, 6.5);

    if (paciente.es_afromexicano) this.drawXInBox(page, 414.4, 755.4, 8.6, 6.6, fontBold, 6.5);
    else this.drawXInBox(page, 446.8, 755.4, 8.5, 6.6, fontBold, 6.5);

    if (paciente.es_migrante_retornado) this.drawXInBox(page, 136.9, 739.6, 8.5, 5.6, fontBold, 6.2);
    else this.drawXInBox(page, 169.6, 739.6, 8.5, 5.6, fontBold, 6.2);

    if (paciente.comunidad_lgbt === true) this.drawXInBox(page, 194.0, 723.7, 8.6, 5.7, fontBold, 6.2);
    else if (String(paciente.comunidad_lgbt || '').toLowerCase().includes('pref')) this.drawXInBox(page, 259.3, 723.7, 8.5, 5.7, fontBold, 6.2);
    else this.drawXInBox(page, 226.7, 723.7, 8.5, 5.7, fontBold, 6.2);

    // 8. ESTANCIA: ATENCIÓN PREHOSPITALARIA, TIEMPO DE TRASLADO, FECHA Y HORA DE INGRESO
    if (datos.atencion_prehospitalaria) {
      this.drawXInBox(page, 145.1, 692.5, 8.5, 10.7, fontBold);
    } else {
      this.drawXInBox(page, 161.2, 692.5, 8.5, 10.7, fontBold);
    }
    if (datos.tiempo_traslado_horas) {
      const tiempoT = this.parseHoraPartsMx(datos.tiempo_traslado_horas);
      this.drawBoxesCentered(page, tiempoT.hh, 251.2, 695.3, 8.25, fontBold, 6.5, 2);
      this.drawBoxesCentered(page, tiempoT.mm, 275.6, 695.3, 8.25, fontBold, 6.5, 2);
    }

    const fechaIngSource = datos.fecha_hora_ingreso || paciente.fecha_hora_ingreso || new Date();
    const fIngreso = this.parseFechaPartsMx(fechaIngSource);
    const hIngreso = this.parseHoraPartsMx(fechaIngSource);
    this.drawBoxesCentered(page, fIngreso.dd, 414.4, 695.3, 8.25, fontBold, 6.5, 2);
    this.drawBoxesCentered(page, fIngreso.mm, 438.9, 695.3, 8.25, fontBold, 6.5, 2);
    this.drawBoxesCentered(page, fIngreso.yyyy, 463.0, 695.3, 8.18, fontBold, 6.5, 4);
    this.drawBoxesCentered(page, hIngreso.hh, 503.9, 695.3, 8.25, fontBold, 6.5, 2);
    this.drawBoxesCentered(page, hIngreso.mm, 528.4, 695.3, 8.25, fontBold, 6.5, 2);

    // 9. TIPO DE URGENCIA, MOTIVO DE ATENCIÓN, TIPO DE CAMA
    const tipoUrg = String(datos.tipo_urgencia || '').toLowerCase();
    if (tipoUrg.includes('no')) this.drawXInBox(page, 177.8, 672.2, 8.6, 10.8, fontBold);
    else this.drawXInBox(page, 112.4, 672.2, 8.7, 10.8, fontBold);

    const motAt = String(datos.motivo_atencion || '').toLowerCase();
    if (motAt.includes('accidente') || motAt.includes('violencia') || motAt.includes('envenen')) {
      this.drawXInBox(page, 120.6, 657.2, 8.5, 11.0, fontBold);
    } else if (motAt.includes('gineco') || motAt.includes('obst')) {
      this.drawXInBox(page, 267.5, 657.4, 8.6, 10.9, fontBold);
    } else if (motAt.includes('pedi')) {
      this.drawXInBox(page, 324.6, 657.4, 8.6, 10.9, fontBold);
    } else {
      this.drawXInBox(page, 226.7, 657.4, 8.6, 10.9, fontBold);
    }

    const tipoCaso = String(datos.tipo_caso || '').toLowerCase();
    if (tipoCaso.includes('choque')) this.drawXInBox(page, 471.0, 657.2, 8.6, 11.0, fontBold);
    else if (tipoCaso.includes('sin cama')) this.drawXInBox(page, 528.8, 657.4, 8.6, 10.9, fontBold);
    else this.drawXInBox(page, 406.2, 657.4, 8.6, 10.9, fontBold);

    // 10. TRASLADO TRANSITORIO, FECHA Y HORA DE ALTA, ALTA POR
    const destRaw = String(datos.destino_unidad || '').trim();
    const cluesMatch = destRaw.toUpperCase().match(/\b[A-Z]{2}[A-Z]{3}\d{6}\b/);
    const destClues = cluesMatch ? cluesMatch[0] : '';
    const destNombre = destClues
      ? destRaw.replace(new RegExp(destClues, 'i'), '').replace(/^[\s\-–:]+|[\s\-–:]+$/g, '').trim()
      : destRaw;

    if (datos.traslado_transferido) {
      this.drawXInBox(page, 128.8, 640.0, 8.5, 10.9, fontBold);
      if (destNombre) this.drawAt(page, destNombre.toUpperCase(), 218.0, 643.0, font, 6.3, 175);
      if (destClues) this.drawBoxesCentered(page, destClues, 430.5, 642.8, 8.15, fontBold, 6.5, 11);
    } else {
      this.drawXInBox(page, 142.2, 640.0, 8.0, 10.9, fontBold);
    }

    if (datos.fecha_hora_alta) {
      const fAlta = this.parseFechaPartsMx(datos.fecha_hora_alta);
      const hAlta = this.parseHoraPartsMx(datos.fecha_hora_alta);
      this.drawBoxesCentered(page, fAlta.dd, 128.88, 628.0, 8.15, fontBold, 6.5, 2);
      this.drawBoxesCentered(page, fAlta.mm, 153.12, 628.0, 8.25, fontBold, 6.5, 2);
      this.drawBoxesCentered(page, fAlta.yyyy, 177.62, 628.0, 8.15, fontBold, 6.5, 4);
      this.drawBoxesCentered(page, hAlta.hh, 218.6, 628.0, 8.15, fontBold, 6.5, 2);
      this.drawBoxesCentered(page, hAlta.mm, 243.0, 628.0, 8.15, fontBold, 6.5, 2);
    }

    const altaPor = String(datos.alta_por || '').toLowerCase();
    if (altaPor.includes('hosp')) this.drawXInBox(page, 120.6, 604.6, 8.4, 10.8, fontBold);
    else if (altaPor.includes('consulta')) this.drawXInBox(page, 169.6, 604.6, 8.4, 10.8, fontBold);
    else if (altaPor.includes('traslado')) {
      this.drawXInBox(page, 226.6, 604.6, 8.4, 10.6, fontBold);
      if (destNombre) this.drawAt(page, destNombre.toUpperCase(), 400.0, 618.5, font, 6.3, 155);
      if (destClues) this.drawBoxesCentered(page, destClues, 332.62, 594.0, 8.15, fontBold, 6.5, 11);
    }
    else if (altaPor.includes('defunc')) this.drawXInBox(page, 161.4, 574.6, 8.5, 10.8, fontBold);
    else if (altaPor.includes('fuga')) this.drawXInBox(page, 120.6, 558.1, 8.5, 10.8, fontBold);
    else if (altaPor.includes('voluntad')) this.drawXInBox(page, 161.4, 558.1, 8.5, 10.8, fontBold);
    else this.drawXInBox(page, 120.6, 574.6, 8.5, 10.8, fontBold);

    // 11. MUJER EN EDAD FÉRTIL (solo aplica a pacientes de sexo femenino)
    if (esMujer) {
      const mef = String(datos.mujer_edad_fertil || '').toLowerCase();
      if (mef.includes('embarazo') && !mef.includes('no estaba')) {
        this.drawXInBox(page, 136.9, 538.9, 8.7, 10.9, fontBold);
        const semRaw = datos.semanas_gestacion || paciente.semanas_gestacion || '';
        const semInt = parseInt(String(semRaw), 10);
        if (!isNaN(semInt) && semInt > 0) {
          this.drawBoxesCentered(page, String(semInt).padStart(2, '0'), 193.5, 541.5, 8.25, fontBold, 6.5, 2);
        }
      } else if (mef.includes('puerperio') && !mef.includes('no estaba')) {
        this.drawXInBox(page, 234.8, 538.9, 8.7, 10.9, fontBold);
      } else {
        this.drawXInBox(page, 398.8, 538.9, 8.5, 10.9, fontBold);
      }
    }

    // 12. AFECCIONES TRATADAS: AFECCIÓN PRINCIPAL, COMORBILIDADES (1..6), CAUSA EXTERNA, HOJA DE LESIONES
    const afecPrinc = String(datos.afeccion_principal || '').trim().toUpperCase();
    if (afecPrinc) {
      this.drawAt(page, afecPrinc, 76.0, 507.5, fontBold, 6.5, 432);
    }
    const cieMain = String(datos.afeccion_principal_cie || '').replace('.', '').trim().toUpperCase();
    if (cieMain) {
      this.drawBoxesCentered(page, cieMain, 520.25, 507.5, 8.19, fontBold, 6.5, 4);
    }

    let comorbs: any[] = [];
    try {
      comorbs = Array.isArray(datos.comorbilidades)
        ? datos.comorbilidades
        : (typeof datos.comorbilidades === 'string' ? JSON.parse(datos.comorbilidades || '[]') : []);
    } catch { comorbs = []; }

    const comorbY = [490.0, 476.8, 463.8, 450.8, 437.8, 424.5];
    for (let i = 0; i < Math.min(comorbs.length, comorbY.length); i++) {
      const it = comorbs[i];
      if (!it) continue;
      const desc = typeof it === 'string' ? it : (it.diagnostico || it.nombre || '');
      const cie = typeof it === 'object' ? (it.cie10 || it.codigo || '') : '';
      if (desc) this.drawAt(page, String(desc).trim().toUpperCase(), 80.0, comorbY[i], font, 6.3, 428);
      if (cie) this.drawBoxesCentered(page, String(cie).replace('.', '').trim().toUpperCase(), 520.25, comorbY[i], 8.19, fontBold, 6.5, 4);
    }

    if (datos.causa_externa && String(datos.causa_externa).trim() && String(datos.causa_externa).trim().toUpperCase() !== 'N/A') {
      this.drawAt(page, String(datos.causa_externa).trim().toUpperCase(), 78.0, 391.2, font, 6.3, 430);
    }

    if (datos.hoja_lesiones_violencia) {
      this.drawXInBox(page, 227.0, 376.7, 8.2, 10.1, fontBold);
      if (datos.hoja_lesiones_folio) {
        const folLes = String(datos.hoja_lesiones_folio).trim().toUpperCase();
        const folAlnum = folLes.replace(/[^A-Z0-9]/g, '');
        if (folAlnum.length <= 8) {
          this.drawBoxesCentered(page, folAlnum, 373.25, 379.5, 8.16, fontBold, 6.5, 8);
        } else {
          this.drawAt(page, folLes, 374.5, 379.5, fontBold, 6.2, 64);
        }
      }
    } else {
      this.drawXInBox(page, 251.2, 376.7, 7.8, 10.1, fontBold);
    }

    // 13. INTERCONSULTAS EN URGENCIAS (3 FILAS + CASILLA NINGUNA)
    let inters: any[] = [];
    try {
      inters = Array.isArray(datos.interconsultas_urgencias)
        ? datos.interconsultas_urgencias
        : (typeof datos.interconsultas_urgencias === 'string' ? JSON.parse(datos.interconsultas_urgencias || '[]') : []);
    } catch { inters = []; }
    const intersValidas = inters.filter((it) => it && (it.especialidad || it.medico_nombre || it.nombre || it.cedula || it.curp));

    if (intersValidas.length === 0) {
      // Marcar casilla NINGUNA (x=57.2..66.4, y=342.4..350.6)
      this.drawXInBox(page, 57.2, 342.4, 9.2, 8.2, fontBold, 7.0);
    } else {
      const interCedY = [356.8, 328.8, 300.8];
      const interRowY = [343.2, 315.4, 287.6];
      for (let i = 0; i < Math.min(intersValidas.length, 3); i++) {
        const it = intersValidas[i];
        if (it.especialidad) {
          this.drawAt(page, String(it.especialidad).trim().toUpperCase(), 80.0, interRowY[i], font, 6.2, 106);
        }
        if (it.cedula) {
          this.drawBoxesCentered(page, String(it.cedula), 446.88, interCedY[i], 8.16, fontBold, 6.2, 13);
        }

        const tieneApellidosSeparados = Boolean(it.primer_apellido || it.segundo_apellido);
        let nom = '';
        let pAp = '';
        let sAp = '';
        if (tieneApellidosSeparados) {
          nom = String(it.medico_nombre || it.nombre_solo || it.nombre || '').trim().toUpperCase();
          pAp = String(it.primer_apellido || '').trim().toUpperCase();
          sAp = String(it.segundo_apellido || '').trim().toUpperCase();
        } else {
          const docParts = this.splitNombre(it.medico_nombre || it.nombre || '');
          nom = (it.nombre_solo || docParts.nombres || '').toUpperCase();
          pAp = docParts.primerApellido.toUpperCase();
          sAp = docParts.segundoApellido.toUpperCase();
        }
        if (nom) this.drawAt(page, nom, 198.0, interRowY[i], font, 6.2, 84);
        if (pAp) this.drawAt(page, pAp, 286.0, interRowY[i], font, 6.2, 65);
        if (sAp) this.drawAt(page, sAp, 355.0, interRowY[i], font, 6.2, 54);
        // CURP especialista: 18 casillas exactas x=414.12..561.0
        if (it.curp) {
          this.drawBoxesCentered(page, String(it.curp), 414.12, interRowY[i] + 1.0, 8.16, fontBold, 6.2, 18);
        }
      }
    }

    // 14. PROCEDIMIENTOS EN URGENCIAS (5 FILAS + CÓDIGO CIE-9 MC 4 casillas x=520.25..553.0)
    let procs: any[] = [];
    try {
      procs = Array.isArray(datos.procedimientos_realizados)
        ? datos.procedimientos_realizados
        : (typeof datos.procedimientos_realizados === 'string'
            ? (datos.procedimientos_realizados.startsWith('[') ? JSON.parse(datos.procedimientos_realizados) : [datos.procedimientos_realizados])
            : []);
    } catch { procs = []; }

    const procY = [258.5, 244.0, 229.5, 214.5, 200.0];
    for (let i = 0; i < Math.min(procs.length, procY.length); i++) {
      const it = procs[i];
      if (!it) continue;
      const desc = typeof it === 'string' ? it : (it.procedimiento || it.nombre || '');
      const cie9 = typeof it === 'object' ? (it.cie9 || it.codigo || '') : '';
      if (desc) this.drawAt(page, String(desc).trim().toUpperCase(), 65.0, procY[i], font, 6.3, 444);
      if (cie9) this.drawBoxesCentered(page, String(cie9).replace('.', '').trim().toUpperCase(), 520.25, procY[i], 8.19, fontBold, 6.5, 4);
    }

    // 15. MEDICAMENTOS SUMINISTRADOS (6 FILAS) + SECCIÓN MENORES DE 5 AÑOS (IRAS / EDAS)
    let meds: any[] = [];
    try {
      meds = Array.isArray(datos.medicamentos_administrados)
        ? datos.medicamentos_administrados
        : (typeof datos.medicamentos_administrados === 'string'
            ? (datos.medicamentos_administrados.startsWith('[') ? JSON.parse(datos.medicamentos_administrados) : [datos.medicamentos_administrados])
            : []);
    } catch { meds = []; }

    const medY = [169.2, 155.8, 142.2, 128.8, 113.8, 98.8];
    for (let i = 0; i < Math.min(meds.length, medY.length); i++) {
      const it = meds[i];
      if (!it) continue;
      const nom = typeof it === 'string' ? it : (it.medicamento || it.nombre || '');
      const pres = typeof it === 'object' ? (it.presentacion || it.dosis || '') : '';
      if (i === 0 && (nom || pres)) {
        // Cubrir sutilmente las etiquetas guía "Nombre genérico" / "Presentación" dentro de la fila 1 si se captura el medicamento #1
        page.drawRectangle({ x: 64, y: 167.2, width: 286, height: 11.5, color: rgb(1, 1, 1) });
      }
      if (nom) this.drawAt(page, String(nom).trim().toUpperCase(), 65.0, medY[i], font, 6.2, 145);
      if (pres) this.drawAt(page, String(pres).trim().toUpperCase(), 215.0, medY[i], font, 6.2, 134);
    }

    // Menores de 5 años (IRAS / EDAS) si se capturó
    let men5: any = null;
    try {
      men5 = typeof datos.seccion_menores_5_anios === 'string'
        ? JSON.parse(datos.seccion_menores_5_anios || '{}')
        : (datos.seccion_menores_5_anios || null);
    } catch { men5 = null; }
    if (men5 && typeof men5 === 'object') {
      const iras = String(men5.iras || '').toLowerCase();
      if (iras.includes('sintom') || iras === '1') this.drawXInBox(page, 447.0, 141.0, 8.6, 10.8, fontBold);
      else if (iras.includes('antib') || iras === '2') this.drawXInBox(page, 447.0, 127.0, 8.6, 10.8, fontBold);
      else if (iras.includes('antiv') || iras === '3') this.drawXInBox(page, 447.0, 111.0, 8.6, 10.8, fontBold);

      const plan = String(men5.edas_plan || men5.plan || '').trim().toUpperCase();
      if (plan === 'A') this.drawXInBox(page, 504.2, 141.0, 8.6, 10.8, fontBold);
      else if (plan === 'B') this.drawXInBox(page, 520.8, 141.0, 8.6, 10.8, fontBold);
      else if (plan === 'C') this.drawXInBox(page, 553.2, 141.0, 8.6, 10.8, fontBold);

      if (men5.sobres !== undefined && men5.sobres !== null && String(men5.sobres).trim() !== '') {
        this.drawBoxesCentered(page, String(men5.sobres).padStart(2, '0'), 503.8, 129.8, 8.25, fontBold, 6.5, 2);
      }
    }

    // 16. PROFESIONAL DE LA SALUD RESPONSABLE (sin colisión con "NOMBRE:", casillas CURP y CÉDULA exactas)
    const medResp = String(datos.medico_responsable || paciente.medico_tratante || '').trim();
    if (medResp) {
      const medParts = this.splitNombre(medResp);
      this.drawAt(page, medParts.nombres.toUpperCase(), 88.0, 62.8, fontBold, 7.0, 158);
      this.drawAt(page, medParts.primerApellido.toUpperCase(), 255.0, 62.8, fontBold, 7.0, 152);
      this.drawAt(page, medParts.segundoApellido.toUpperCase(), 418.0, 62.8, fontBold, 7.0, 142);
    }
    if (datos.medico_curp) {
      // C.U.R.P. responsable: 18 casillas exactas x=79.50..226.50
      this.drawBoxesCentered(page, datos.medico_curp, 79.50, 43.2, 8.16, fontBold, 6.5, 18);
    }
    const medCed = String(datos.medico_cedula || '').trim();
    if (medCed) {
      // CÉDULA PROFESIONAL: 10 casillas exactas x=299.88..381.38
      this.drawBoxesCentered(page, medCed, 299.88, 43.2, 8.15, fontBold, 6.5, 10);
    }

    const bytes = await doc.save();
    this.sendDoc(res, `SINBA16_${paciente.expediente_clinico || 'doc'}`, bytes);
  }

  /**
   * Dibuja cada carácter centrado matemáticamente dentro de celdas con bordes exactos no uniformes `edges` ([x0, x1, ..., xN]).
   */
  private static drawBoxesByEdges(
    page: PDFPage,
    text: any,
    edges: number[],
    y: number,
    font: PDFFont,
    size = 6.5,
    alignRight = false
  ) {
    if (text === undefined || text === null || text === '' || edges.length < 2) return;
    const maxChars = edges.length - 1;
    let str = String(text).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, maxChars);
    if (!str) return;
    if (alignRight && str.length < maxChars) {
      str = str.padStart(maxChars, ' ');
    }
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === ' ') continue;
      const cellW = edges[i + 1] - edges[i];
      const chW = font.widthOfTextAtSize(ch, size);
      const cx = edges[i] + (cellW - chW) / 2;
      page.drawText(ch, {
        x: cx,
        y,
        size,
        font,
        color: rgb(0, 0, 0),
      });
    }
  }

  /**
   * Dibuja una 'X' centrada matemáticamente alrededor de un punto (centerX, centerY).
   */
  private static drawXCentered(
    page: PDFPage,
    centerX: number,
    centerY: number,
    fontBold: PDFFont,
    size = 7.0
  ) {
    const xW = fontBold.widthOfTextAtSize('X', size);
    page.drawText('X', {
      x: centerX - xW / 2,
      y: centerY - size * 0.36,
      size,
      font: fontBold,
      color: rgb(0, 0, 0),
    });
  }

  public static async generarSINBA14(res: Response, datos: any, paciente: any): Promise<void> {
    const tPath = this.getTemplatePath('sinba14.template.pdf');
    if (!tPath) {
      throw new Error('Plantilla oficial sinba14.template.pdf no encontrada en el servidor');
    }

    const doc = await PDFDocument.load(fs.readFileSync(tPath));
    const page = doc.getPage(0);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

    const areaNombres: Record<string, string> = {
      admision: 'ADMISIÓN CONTINUA',
      urgencias: 'URGENCIAS',
      hospitalizacion: 'HOSPITALIZACIÓN',
      consulta_externa: 'CONSULTA EXTERNA',
      tococirugia: 'TOCOCIRUGÍA',
      pediatria: 'PEDIATRÍA',
    };

    // 1. FOLIO (8 casillas x=501.12..564.38, y=932..941)
    const folioRaw = String(datos.folio || paciente.expediente_clinico || '').trim();
    if (folioRaw) {
      if (/^[A-Z0-9]{1,8}$/i.test(folioRaw)) {
        this.drawBoxesCentered(page, folioRaw.toUpperCase(), 501.12, 934.0, 7.91, fontBold, 7.0, 8, true);
      } else {
        const tw = fontBold.widthOfTextAtSize(folioRaw, 7.2);
        const fx = 501.12 + Math.max(2, (63.3 - tw) / 2);
        this.drawAt(page, folioRaw, fx, 934.2, fontBold, 7.2, 62);
      }
    }

    // 2. PACIENTE NOMBRE (línea base y=913.6)
    this.drawAt(page, (paciente.nombre || '').toUpperCase(), 84.0, 915.6, fontBold, 7.5, 168);
    this.drawAt(page, (paciente.apellido_paterno || '').toUpperCase(), 262.0, 915.6, fontBold, 7.5, 152);
    this.drawAt(page, (paciente.apellido_materno || '').toUpperCase(), 424.0, 915.6, fontBold, 7.5, 132);

    // 3. C.U.R.P. (18 celdas con anchos exactos medidos), FECHA DE NACIMIENTO, ENTIDAD O PAÍS DE NACIMIENTO
    const curpPacEdges = [
      74.8, 85.9, 97.0, 108.0, 117.5, 127.2, 136.6, 146.5, 156.0, 165.5,
      175.2, 183.2, 191.1, 198.9, 206.9, 214.9, 222.8, 230.8, 238.8,
    ];
    if (paciente.curp) {
      this.drawBoxesByEdges(page, paciente.curp, curpPacEdges, 901.8, fontBold, 6.5);
    }
    const dob = this.parseFechaParts(paciente.fecha_nacimiento);
    this.drawBoxesByEdges(page, dob.dd, [302.1, 310.0, 317.9], 901.8, fontBold, 6.5);
    this.drawBoxesByEdges(page, dob.mm, [325.6, 333.6, 341.6], 901.8, fontBold, 6.5);
    this.drawBoxesByEdges(page, dob.yyyy, [349.5, 357.6, 365.5, 373.4, 381.1], 901.8, fontBold, 6.5);
    const entidadNac = String(paciente.entidad_nacimiento || paciente.pais_nacimiento || paciente.lugar_nacimiento || '').trim().toUpperCase();
    if (entidadNac) {
      this.drawAt(page, entidadNac, 470.0, 901.6, fontBold, 6.5, 92);
    }

    // 4. EDAD CUMPLIDA & SEXO (Años: 3 casillas exactas x=325.62..349.62)
    const edadNum = typeof paciente.edad === 'number' ? paciente.edad : parseInt(paciente.edad || '0', 10);
    if (!isNaN(edadNum) && edadNum >= 1) {
      this.drawBoxesByEdges(page, String(edadNum), [325.62, 333.62, 341.62, 349.62], 889.0, fontBold, 6.5, true);
    } else if (paciente.edad_meses && Number(paciente.edad_meses) > 0) {
      this.drawBoxesByEdges(page, String(paciente.edad_meses).padStart(2, '0'), [246.62, 254.5, 262.38], 889.0, fontBold, 6.5);
    } else if (paciente.edad_dias !== undefined && paciente.edad_dias !== null && Number(paciente.edad_dias) >= 1) {
      this.drawBoxesByEdges(page, String(paciente.edad_dias).padStart(2, '0'), [175.38, 183.12, 191.12], 889.0, fontBold, 6.5);
    } else if (paciente.fecha_nacimiento) {
      this.drawBoxesByEdges(page, '01', [96.88, 108.0, 117.62], 889.0, fontBold, 6.5);
    }

    const sexoNorm = String(paciente.sexo || '').trim().toUpperCase();
    const esHombre = sexoNorm === 'M' || sexoNorm === 'H' || sexoNorm.startsWith('MASC') || sexoNorm.startsWith('HOMBRE');
    const esMujer = sexoNorm === 'F' || sexoNorm.startsWith('FEM') || sexoNorm.startsWith('MUJ');
    const esInter = sexoNorm.includes('INTER');
    if (esHombre) {
      this.drawXCentered(page, 417.5, 890.0, fontBold);
    } else if (esMujer) {
      this.drawXCentered(page, 457.5, 890.0, fontBold);
    } else if (esInter) {
      this.drawXCentered(page, 497.5, 890.0, fontBold);
    }

    // 5. AFILIACIÓN A LOS SERVICIOS DE SALUD (centros exactos cy=874.0)
    const afil = String(paciente.afiliacion || datos.afiliacion || '').toLowerCase();
    if (afil.includes('no espec')) this.drawXCentered(page, 151.0, 874.0, fontBold);
    else if (afil.includes('ningun')) this.drawXCentered(page, 203.0, 874.0, fontBold);
    else if (afil.includes('issste')) this.drawXCentered(page, 274.5, 874.0, fontBold);
    else if (afil.includes('pemex')) this.drawXCentered(page, 306.2, 874.0, fontBold);
    else if (afil.includes('sedena')) this.drawXCentered(page, 338.0, 874.0, fontBold);
    else if (afil.includes('semar')) this.drawXCentered(page, 377.5, 874.0, fontBold);
    else if (afil.includes('imss bienestar') || afil.includes('opd') || afil.includes('bienestar')) this.drawXCentered(page, 473.5, 874.0, fontBold);
    else if (afil.includes('imss')) this.drawXCentered(page, 242.8, 874.0, fontBold);
    else if (afil.includes('issfam')) this.drawXCentered(page, 442.0, 874.0, fontBold);
    else if (afil.includes('otra')) this.drawXCentered(page, 409.3, 874.0, fontBold);
    else if (afil.includes('ignora')) this.drawXCentered(page, 529.0, 874.0, fontBold);
    else this.drawXCentered(page, 473.5, 874.0, fontBold);

    // GRATUIDAD & NÚM. AFILIACIÓN (18 casillas x=238.62..381.12)
    const grat = datos.gratuidad !== undefined ? datos.gratuidad : paciente.gratuidad;
    if (grat !== false) this.drawXCentered(page, 91.5, 861.5, fontBold);
    else this.drawXCentered(page, 123.5, 861.5, fontBold);

    const numAfil = paciente.num_afiliacion || datos.num_afiliacion || '';
    if (numAfil) {
      this.drawBoxesCentered(page, numAfil, 238.62, 859.8, 7.92, fontBold, 6.5, 18);
    }

    // 6. NACIÓ EN EL HOSPITAL (< 3 meses), PESO (kg · gr), TALLA (cm), ESTADO CONYUGAL
    if (datos.nacio_en_hospital === true) {
      this.drawXCentered(page, 123.5, 849.5, fontBold);
    } else if (datos.nacio_en_hospital === false) {
      this.drawXCentered(page, 152.0, 849.5, fontBold);
    }
    if (datos.peso_kg !== undefined && datos.peso_kg !== null && String(datos.peso_kg).trim() !== '') {
      const pesoNum = parseFloat(String(datos.peso_kg));
      if (!isNaN(pesoNum) && pesoNum > 0) {
        const kg = Math.floor(pesoNum);
        const gr = Math.round((pesoNum - kg) * 1000);
        this.drawBoxesByEdges(page, String(kg), [206.88, 214.75, 222.75, 230.88], 848.2, fontBold, 6.5, true);
        this.drawBoxesByEdges(page, String(gr).padStart(3, '0'), [238.62, 246.62, 254.5, 262.38], 848.2, fontBold, 6.5);
      }
    }
    if (datos.talla_cm !== undefined && datos.talla_cm !== null && String(datos.talla_cm).trim() !== '') {
      const tallaInt = Math.round(parseFloat(String(datos.talla_cm)));
      if (!isNaN(tallaInt) && tallaInt > 0) {
        this.drawBoxesByEdges(page, String(tallaInt), [302.12, 310.0, 317.88, 325.62], 848.2, fontBold, 6.5, true);
      }
    }
    if (paciente.estado_civil) {
      this.drawAt(page, String(paciente.estado_civil).trim().toUpperCase(), 448.0, 848.8, font, 6.5, 98);
    }

    // 7. DOMICILIO (sin valores ficticios hardcodeados)
    const domEnt = String(paciente.domicilio_entidad || paciente.domicilio_pais || '').trim().toUpperCase();
    const domMun = String(paciente.domicilio_municipio || '').trim().toUpperCase();
    const domLoc = String(paciente.domicilio_localidad || '').trim().toUpperCase();
    const domCp = String(paciente.domicilio_cp || '').trim();
    const domTipoVial = String(paciente.domicilio_tipo_vialidad || '').trim().toUpperCase();
    const domRaw = String(paciente.domicilio || '').replace(/^[,\s]+|[,\s]+$/g, '').trim();
    const domVial = String(paciente.domicilio_nombre_vialidad || (domRaw ? domRaw.split(/[,#]/)[0] : '')).trim().toUpperCase();
    const domNumExt = String(paciente.domicilio_num_exterior || '').trim().toUpperCase();
    const domNumInt = String(paciente.domicilio_num_interior || '').trim().toUpperCase();
    const domTipoAsent = String(paciente.domicilio_tipo_asentamiento || '').trim().toUpperCase();
    const domNomAsent = String(paciente.domicilio_nombre_asentamiento || '').trim().toUpperCase();

    if (domEnt) this.drawAt(page, domEnt, 159.0, 827.5, font, 6.5, 128);
    if (domMun) this.drawAt(page, domMun, 392.0, 827.5, font, 6.5, 140);
    if (domLoc) this.drawAt(page, domLoc, 111.0, 816.5, font, 6.5, 134);
    if (domCp) this.drawBoxesCentered(page, domCp, 341.62, 816.2, 7.90, fontBold, 6.5, 5);
    if (domTipoVial) this.drawAt(page, domTipoVial, 457.0, 816.5, font, 6.5, 105);
    if (domVial) this.drawAt(page, domVial, 139.0, 805.2, font, 6.5, 122);
    if (domNumExt) this.drawAt(page, domNumExt, 304.0, 805.2, font, 6.3, 22);
    if (domNumInt) this.drawAt(page, domNumInt, 360.0, 805.2, font, 6.3, 22);
    if (domTipoAsent) this.drawAt(page, domTipoAsent, 465.0, 805.2, font, 6.5, 98);
    if (domNomAsent) this.drawAt(page, domNomAsent, 149.0, 794.2, font, 6.5, 182);
    if (paciente.telefono) {
      this.drawBoxesCentered(page, paciente.telefono, 428.88, 794.0, 8.02, fontBold, 6.5, 10);
    }

    // 8. GRUPOS PRIORITARIOS (centros exactos)
    if (paciente.es_indigena) this.drawXCentered(page, 142.2, 779.0, fontBold);
    else this.drawXCentered(page, 179.5, 779.0, fontBold);

    if (paciente.habla_lengua_indigena) {
      this.drawXCentered(page, 361.8, 779.0, fontBold);
      if (paciente.lengua_indigena) this.drawAt(page, String(paciente.lengua_indigena).trim().toUpperCase(), 457.0, 777.0, font, 6.5, 105);
    } else {
      this.drawXCentered(page, 393.5, 779.0, fontBold);
    }

    if (paciente.es_afromexicano) this.drawXCentered(page, 142.2, 758.5, fontBold);
    else this.drawXCentered(page, 179.5, 758.5, fontBold);

    if (paciente.es_migrante_retornado) this.drawXCentered(page, 361.8, 759.2, fontBold);
    else this.drawXCentered(page, 393.5, 759.2, fontBold);

    if (paciente.comunidad_lgbt === true) this.drawXCentered(page, 187.2, 743.2, fontBold);
    else if (String(paciente.comunidad_lgbt || '').toLowerCase().includes('pref')) this.drawXCentered(page, 250.8, 743.2, fontBold);
    else this.drawXCentered(page, 219.0, 743.2, fontBold);

    // 9. ESTANCIA: EXPEDIENTE, TIPO DE SERVICIO, SERVICIOS, INGRESO, EGRESO, TERAPIAS
    if (paciente.expediente_clinico) {
      this.drawAt(page, String(paciente.expediente_clinico), 90.0, 716.8, fontBold, 7.5, 84);
    }
    const tipoServ = String(datos.tipo_servicio || '').toLowerCase();
    if (tipoServ.includes('corta')) this.drawXCentered(page, 243.5, 681.5, fontBold);
    else this.drawXCentered(page, 243.5, 706.2, fontBold);

    const servIngreso = areaNombres[String(paciente.area_ingreso || '').toLowerCase()] || areaNombres[String(paciente.area_actual || '').toLowerCase()] || '';
    const servEgreso = areaNombres[String(paciente.area_actual || '').toLowerCase()] || servIngreso;
    if (servIngreso) this.drawAt(page, servIngreso, 297.0, 716.5, font, 6.5, 232);
    if (servEgreso && (datos.fecha_egreso || paciente.fecha_hora_alta)) {
      this.drawAt(page, servEgreso, 297.0, 681.5, font, 6.5, 232);
    }

    // Fechas INGRESO y EGRESO usando bordes exactos no uniformes de la plantilla (sin pisar "Día Mes Año")
    const fIng = this.parseFechaPartsMx(datos.fecha_ingreso || paciente.fecha_hora_ingreso || new Date());
    this.drawBoxesByEdges(page, fIng.dd, [74.8, 85.9, 97.0], 699.2, fontBold, 6.5);
    this.drawBoxesByEdges(page, fIng.mm, [108.0, 117.5, 127.2], 699.2, fontBold, 6.5);
    this.drawBoxesByEdges(page, fIng.yyyy, [136.6, 146.5, 156.0, 165.5, 175.2], 699.2, fontBold, 6.5);

    if (datos.fecha_egreso || paciente.fecha_hora_alta) {
      const fEg = this.parseFechaPartsMx(datos.fecha_egreso || paciente.fecha_hora_alta);
      this.drawBoxesByEdges(page, fEg.dd, [74.8, 85.9, 97.0], 674.8, fontBold, 6.5);
      this.drawBoxesByEdges(page, fEg.mm, [108.0, 117.5, 127.2], 674.8, fontBold, 6.5);
      this.drawBoxesByEdges(page, fEg.yyyy, [136.6, 146.5, 156.0, 165.5, 175.2], 674.8, fontBold, 6.5);
    }

    if (datos.dias_uti && Number(datos.dias_uti) > 0) {
      this.drawBoxesCentered(page, String(datos.dias_uti).padStart(2, '0'), 405.0, 669.5, 8.0, fontBold, 6.5, 2);
    }
    if (datos.dias_terapia_intermedia && Number(datos.dias_terapia_intermedia) > 0) {
      this.drawBoxesCentered(page, String(datos.dias_terapia_intermedia).padStart(2, '0'), 405.0, 659.2, 8.0, fontBold, 6.5, 2);
    }

    // 10. PROCEDENCIA & MOTIVO DE EGRESO (centros exactos)
    const proc = String(datos.procedencia || '').toLowerCase();
    if (proc.includes('consulta')) this.drawXCentered(page, 63.5, 634.8, fontBold);
    else if (proc.includes('urgenc')) this.drawXCentered(page, 132.0, 634.8, fontBold);
    else if (proc.includes('refer')) this.drawXCentered(page, 179.5, 634.8, fontBold);
    else if (proc.includes('cunero')) this.drawXCentered(page, 409.5, 634.8, fontBold);
    else if (proc) this.drawXCentered(page, 466.0, 634.8, fontBold);
    else this.drawXCentered(page, 132.0, 634.8, fontBold);

    const motEg = String(datos.motivo_egreso || '').toLowerCase();
    if (motEg.includes('curac')) this.drawXCentered(page, 63.5, 613.5, fontBold);
    else if (motEg.includes('mejor')) this.drawXCentered(page, 112.8, 613.5, fontBold);
    else if (motEg.includes('volunt')) this.drawXCentered(page, 160.8, 613.5, fontBold);
    else if (motEg.includes('traslado')) this.drawXCentered(page, 203.5, 613.5, fontBold);
    else if (motEg.includes('defunc')) this.drawXCentered(page, 63.5, 598.0, fontBold);
    else if (motEg.includes('fuga')) this.drawXCentered(page, 450.0, 598.0, fontBold);
    else if (motEg.includes('otro')) this.drawXCentered(page, 489.8, 598.0, fontBold);
    else this.drawXCentered(page, 112.8, 613.5, fontBold);

    // 11. MUJER EN EDAD FÉRTIL (solo aplica a sexo femenino)
    if (esMujer) {
      const mef = String(datos.mujer_edad_fertil || '').toLowerCase();
      if (mef.includes('embarazo') && !mef.includes('no estaba')) this.drawXCentered(page, 122.5, 586.8, fontBold);
      else if (mef.includes('puerperio') && !mef.includes('no estaba')) this.drawXCentered(page, 171.5, 586.8, fontBold);
      else this.drawXCentered(page, 307.0, 586.8, fontBold);
    }

    // 12. AFECCIÓN PRINCIPAL, PRIMERA VEZ / SUBSECUENTE, COMORBILIDADES (1..6), CAUSA EXTERNA, INFECCIÓN
    const afecPrinc = String(datos.afeccion_principal || '').trim().toUpperCase();
    if (afecPrinc) this.drawAt(page, afecPrinc, 92.0, 564.2, fontBold, 6.5, 422);
    const cieMain = String(datos.afeccion_principal_cie || '').replace('.', '').trim().toUpperCase();
    if (cieMain) this.drawBoxesCentered(page, cieMain, 524.88, 563.5, 7.97, fontBold, 6.5, 4);

    if (datos.afeccion_primera_vez !== false) this.drawXCentered(page, 115.0, 554.8, fontBold);
    else this.drawXCentered(page, 179.5, 554.8, fontBold);

    let comorbs: any[] = [];
    try {
      comorbs = Array.isArray(datos.comorbilidades)
        ? datos.comorbilidades
        : (typeof datos.comorbilidades === 'string' ? JSON.parse(datos.comorbilidades || '[]') : []);
    } catch { comorbs = []; }

    const comorbY = [542.6, 531.4, 520.2, 509.0, 497.8, 486.6];
    for (let i = 0; i < Math.min(comorbs.length, comorbY.length); i++) {
      const it = comorbs[i];
      if (!it) continue;
      const desc = typeof it === 'string' ? it : (it.diagnostico || it.nombre || '');
      const cie = typeof it === 'object' ? (it.cie10 || it.codigo || '') : '';
      if (desc) this.drawAt(page, String(desc).trim().toUpperCase(), 68.0, comorbY[i], font, 6.3, 445);
      if (cie) this.drawBoxesCentered(page, String(cie).replace('.', '').trim().toUpperCase(), 524.88, comorbY[i] - 0.5, 7.97, fontBold, 6.5, 4);
    }

    if (datos.causa_externa && String(datos.causa_externa).trim() && String(datos.causa_externa).trim().toUpperCase() !== 'N/A') {
      this.drawAt(page, String(datos.causa_externa).trim().toUpperCase(), 62.0, 455.2, font, 6.3, 455);
    }
    if (datos.infeccion_intrahospitalaria) this.drawXCentered(page, 152.0, 444.0, fontBold);
    else this.drawXCentered(page, 179.5, 444.0, fontBold);

    // 13. PROCEDIMIENTOS DIAGNÓSTICOS, TERAPÉUTICOS Y QUIRÚRGICOS (8 FILAS)
    let procs: any[] = [];
    try {
      procs = Array.isArray(datos.procedimientos_quirurgicos)
        ? datos.procedimientos_quirurgicos
        : (typeof datos.procedimientos_quirurgicos === 'string'
            ? (datos.procedimientos_quirurgicos.startsWith('[') ? JSON.parse(datos.procedimientos_quirurgicos) : [datos.procedimientos_quirurgicos])
            : []);
    } catch { procs = []; }

    const procY = [405.8, 395.1, 384.4, 373.8, 363.0, 352.4, 341.7, 331.1];
    const procQuirY = [409.2, 398.5, 387.8, 377.1, 366.4, 355.7, 345.0, 334.3];
    const procCieY = [404.8, 394.0, 383.2, 372.3, 361.5, 350.6, 339.8, 329.0];
    for (let i = 0; i < Math.min(procs.length, procY.length); i++) {
      const it = procs[i];
      if (!it) continue;
      const desc = typeof it === 'string' ? it : (it.procedimiento || it.nombre || '');
      const cie9 = typeof it === 'object' ? (it.cie9 || it.codigo || '') : '';
      if (desc) this.drawAt(page, String(desc).trim().toUpperCase(), 60.0, procY[i], font, 6.2, 326);
      if (typeof it === 'object') {
        const esFuera = it.fuera_quirofano === true || it.en_quirofano === false;
        if (esFuera) {
          this.drawXCentered(page, 462.2, procQuirY[i], fontBold, 6.5);
        } else {
          this.drawXCentered(page, 430.0, procQuirY[i], fontBold, 6.5);
        }
      }
      if (cie9) {
        this.drawBoxesCentered(page, String(cie9).replace('.', '').trim().toUpperCase(), 525.0, procCieY[i], 7.94, fontBold, 6.5, 4);
      }
    }

    // 14. TIPO DE ANESTESIA & HOJA DE ATENCIÓN POR VIOLENCIA Y/O LESIÓN (casillas blancas vacías DEBAJO del dígito: cy=316.5)
    const anest = String(datos.tipo_anestesia || '').toLowerCase();
    if (anest.includes('general')) this.drawXCentered(page, 123.0, 316.5, fontBold, 6.5);
    else if (anest.includes('regional')) this.drawXCentered(page, 171.0, 316.5, fontBold, 6.5);
    else if (anest.includes('sedac')) this.drawXCentered(page, 211.5, 316.5, fontBold, 6.5);
    else if (anest.includes('local')) this.drawXCentered(page, 251.2, 316.5, fontBold, 6.5);
    else if (anest.includes('combin')) this.drawXCentered(page, 282.8, 316.5, fontBold, 6.5);
    else this.drawXCentered(page, 330.0, 316.5, fontBold, 6.5);

    if (datos.hoja_lesiones_violencia) {
      this.drawXCentered(page, 529.0, 316.5, fontBold, 6.5);
      if (datos.hoja_lesiones_folio) {
        const folLes = String(datos.hoja_lesiones_folio).trim().toUpperCase();
        const folAlnum = folLes.replace(/[^A-Z0-9]/g, '');
        if (folAlnum.length <= 8) {
          this.drawBoxesCentered(page, folAlnum, 461.5, 306.0, 7.94, fontBold, 6.5, 8);
        } else {
          this.drawAt(page, folLes, 462.5, 306.0, fontBold, 6.2, 62);
        }
      }
    } else {
      this.drawXCentered(page, 553.0, 316.5, fontBold, 6.5);
    }

    // 15. ATENCIÓN OBSTÉTRICA (SOLO aplica a pacientes de sexo femenino)
    if (esMujer) {
      const gVal = datos.gesta ?? paciente.gesta;
      const pVal = datos.para ?? paciente.para;
      const aVal = datos.abortos ?? datos.aborto ?? paciente.aborto;
      const cVal = datos.cesareas ?? datos.cesarea ?? paciente.cesarea;

      if (gVal !== undefined && gVal !== null && String(gVal).trim() !== '') {
        this.drawBoxesByEdges(page, String(gVal).padStart(2, '0'), [146.5, 156.0, 165.5], 288.2, fontBold, 6.5);
      }
      if (pVal !== undefined && pVal !== null && String(pVal).trim() !== '') {
        this.drawBoxesByEdges(page, String(pVal).padStart(2, '0'), [198.9, 206.9, 214.9], 288.2, fontBold, 6.5);
      }
      if (aVal !== undefined && aVal !== null && String(aVal).trim() !== '') {
        this.drawBoxesByEdges(page, String(aVal).padStart(2, '0'), [246.6, 254.5, 262.4], 288.2, fontBold, 6.5);
      }
      if (cVal !== undefined && cVal !== null && String(cVal).trim() !== '') {
        this.drawBoxesByEdges(page, String(cVal).padStart(2, '0'), [302.1, 310.0, 317.9], 288.2, fontBold, 6.5);
      }

      const semRaw = datos.semanas_gestacion || paciente.semanas_gestacion || '';
      const semInt = parseInt(String(semRaw), 10);
      if (!isNaN(semInt) && semInt > 0) {
        this.drawBoxesByEdges(page, String(semInt).padStart(2, '0'), [532.9, 541.0, 548.9], 288.2, fontBold, 6.5);
      }

      const tParto = String(datos.tipo_parto || '').toLowerCase();
      if (tParto && !tParto.includes('no aplica')) {
        if (tParto.includes('eutóc') || tParto.includes('eutoc')) {
          this.drawXCentered(page, 132.5, 242.5, fontBold, 6.5);
          this.drawXCentered(page, 179.8, 242.5, fontBold, 6.5);
        } else if (tParto.includes('distóc') || tParto.includes('distoc')) {
          this.drawXCentered(page, 132.5, 242.5, fontBold, 6.5);
          this.drawXCentered(page, 211.5, 242.5, fontBold, 6.5);
        } else if (tParto.includes('cesár') || tParto.includes('cesar')) {
          this.drawXCentered(page, 132.5, 242.5, fontBold, 6.5);
          this.drawXCentered(page, 259.0, 242.5, fontBold, 6.5);
        } else if (tParto.includes('aborto')) {
          this.drawXCentered(page, 132.5, 270.8, fontBold, 6.5);
        }
      }

      const prod = String(datos.producto_embarazo || '').toLowerCase();
      if (prod && !prod.includes('no aplica')) {
        if (prod.includes('gemelar')) this.drawXCentered(page, 211.5, 221.8, fontBold, 6.5);
        else if (prod.includes('tres')) this.drawXCentered(page, 259.0, 221.8, fontBold, 6.5);
        else if (prod.includes('únic') || prod.includes('unic')) this.drawXCentered(page, 179.8, 221.8, fontBold, 6.5);
      }

      const pf = String(datos.metodo_planificacion_familiar || paciente.metodo_planificacion_familiar || '').toLowerCase();
      if (pf) {
        if (pf.includes('ningun')) this.drawXCentered(page, 409.5, 270.8, fontBold, 6.5);
        else if (pf.includes('oral')) this.drawXCentered(page, 450.2, 270.8, fontBold, 6.5);
        else if (pf.includes('mensual')) this.drawXCentered(page, 497.8, 270.8, fontBold, 6.5);
        else if (pf.includes('bimestral')) this.drawXCentered(page, 409.5, 261.2, fontBold, 6.5);
        else if (pf.includes('1 varilla') || pf.includes('una varilla')) this.drawXCentered(page, 474.2, 261.2, fontBold, 6.5);
        else if (pf.includes('medicado')) this.drawXCentered(page, 474.2, 242.5, fontBold, 6.5);
        else if (pf.includes('cobre') || pf.includes('diu') || pf.includes('intrauterino')) this.drawXCentered(page, 409.5, 251.8, fontBold, 6.5);
        else if (pf.includes('femenino')) this.drawXCentered(page, 474.2, 251.8, fontBold, 6.5);
        else if (pf.includes('masculino')) this.drawXCentered(page, 409.5, 242.5, fontBold, 6.5);
        else if (pf.includes('parche')) this.drawXCentered(page, 521.5, 242.5, fontBold, 6.5);
        else if (pf.includes('otb') || pf.includes('salpingo')) this.drawXCentered(page, 409.5, 232.8, fontBold, 6.5);
        else if (pf.includes('trimestral')) this.drawXCentered(page, 409.5, 221.8, fontBold, 6.5);
        else if (pf.includes('2 varillas') || pf.includes('doble varilla')) this.drawXCentered(page, 474.2, 221.8, fontBold, 6.5);
        else if (pf.includes('otro')) this.drawXCentered(page, 450.2, 232.8, fontBold, 6.5);
      }
    }

    // 16. PROFESIONAL DE LA SALUD RESPONSABLE (sin datos ficticios; bordes exactos para CURP y Cédula)
    const medResp = String(datos.medico_responsable || paciente.medico_tratante || '').trim();
    if (medResp) {
      const docParts = this.splitNombre(medResp);
      this.drawAt(page, docParts.nombres.toUpperCase(), 92.0, 78.0, fontBold, 7.0, 165);
      this.drawAt(page, docParts.primerApellido.toUpperCase(), 268.0, 78.0, fontBold, 7.0, 152);
      this.drawAt(page, docParts.segundoApellido.toUpperCase(), 428.0, 78.0, fontBold, 7.0, 118);
    }
    const profCurpEdges = [
      85.9, 97.0, 108.0, 117.5, 127.2, 136.6, 146.5, 156.0, 165.5, 175.2,
      183.2, 191.1, 198.9, 206.9, 214.9, 222.8, 230.8, 238.8, 246.6,
    ];
    if (datos.medico_curp) {
      this.drawBoxesByEdges(page, datos.medico_curp, profCurpEdges, 59.5, fontBold, 6.5);
    }
    const medCed = String(datos.medico_cedula || '').trim();
    if (medCed) {
      this.drawBoxesCentered(page, medCed, 310.0, 59.5, 7.91, fontBold, 6.5, 11);
    }

    const bytes = await doc.save();
    this.sendDoc(res, `SINBA14_${paciente.expediente_clinico || 'doc'}`, bytes);
  }
}
