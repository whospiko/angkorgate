import {
    BadRequestException,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    Res,
    StreamableFile,
    UploadedFile,
    UseGuards,
    UseInterceptors,
    Body,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
    ApiBearerAuth,
    ApiBody,
    ApiConsumes,
    ApiOperation,
    ApiParam,
    ApiQuery,
    ApiResponse,
    ApiSecurity,
    ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { PermissionsGuard } from '../../rbac/guards/permissions.guard';
import { Permissions } from '../../rbac/decorators/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { UnifiedAuthGuard } from '../../auth/guards/unified-auth.guard';
import { SkipTransform } from '../../common/decorators/skip-transform.decorator';
import {
    ALLOWED_DOCUMENT_MIME_TYPES,
    EmployeeDocumentsService,
    MAX_DOCUMENT_FILE_SIZE,
    type UploadedDocumentFile,
} from '../services/employee-documents.service';
import { UploadEmployeeDocumentDto } from '../dto/employee-document.dto';

@ApiTags('Employees')
@ApiBearerAuth('bearerAuth')
@ApiSecurity('apiKeyAuth')
@UseGuards(UnifiedAuthGuard, PermissionsGuard)
@Controller('employees')
export class EmployeeDocumentsController {
    constructor(private readonly documents: EmployeeDocumentsService) {}

    @Get('documents/expiring')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'List employee documents expiring within N days' })
    @ApiQuery({ name: 'days', required: false, example: '30', description: 'Lookahead window in days (default 30)' })
    @ApiResponse({ status: 200, description: 'List of expiring documents' })
    getExpiring(@Query('days') days?: string) {
        const parsed = days !== undefined ? parseInt(days, 10) : 30;
        return this.documents.getExpiringDocuments(Number.isNaN(parsed) ? 30 : parsed);
    }

    @Get(':id/documents')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'List documents for an employee' })
    @ApiParam({ name: 'id', description: 'Employee UUID' })
    @ApiResponse({ status: 200, description: 'Employee documents list' })
    list(@Param('id', ParseUUIDPipe) id: string) {
        return this.documents.listForEmployee(id);
    }

    @Post(':id/documents')
    @Permissions('employee:write')
    @UseInterceptors(
        FileInterceptor('file', {
            limits: { fileSize: MAX_DOCUMENT_FILE_SIZE },
            fileFilter: (_req, file, cb) => {
                if (
                    ALLOWED_DOCUMENT_MIME_TYPES.includes(
                        file.mimetype as (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number],
                    )
                ) {
                    cb(null, true);
                } else {
                    cb(
                        new BadRequestException(
                            'Unsupported file type. Allowed types: JPEG, PNG, WEBP, PDF',
                        ),
                        false,
                    );
                }
            },
        }),
    )
    @ApiConsumes('multipart/form-data')
    @ApiOperation({ summary: 'Upload an employee document (JPEG, PNG, WEBP, PDF up to 10MB)' })
    @ApiParam({ name: 'id', description: 'Employee UUID' })
    @ApiBody({
        schema: {
            type: 'object',
            required: ['file', 'title', 'docType'],
            properties: {
                file: { type: 'string', format: 'binary' },
                title: { type: 'string' },
                docType: { type: 'string', enum: ['contract', 'id_card', 'certificate', 'other'] },
                expiryDate: { type: 'string', example: '2027-06-30' },
                notes: { type: 'string' },
            },
        },
    })
    @ApiResponse({ status: 201, description: 'Document uploaded' })
    upload(
        @Param('id', ParseUUIDPipe) id: string,
        @UploadedFile() file: UploadedDocumentFile | undefined,
        @Body() dto: UploadEmployeeDocumentDto,
        @CurrentUser('id') actorId: string,
    ) {
        return this.documents.uploadDocument(id, file, dto, actorId);
    }

    @Get(':id/documents/:docId/file')
    @SkipTransform()
    @Permissions('employee:read')
    @ApiOperation({ summary: 'Download or preview an employee document file' })
    @ApiParam({ name: 'id', description: 'Employee UUID' })
    @ApiParam({ name: 'docId', description: 'Document UUID' })
    @ApiResponse({ status: 200, description: 'Document binary stream' })
    async downloadFile(
        @Param('id', ParseUUIDPipe) id: string,
        @Param('docId', ParseUUIDPipe) docId: string,
        @Res({ passthrough: true }) res: Response,
    ): Promise<StreamableFile> {
        const { document, buffer } = await this.documents.getDocumentFile(id, docId);
        const safeName = document.fileName.replace(/["\r\n]/g, '_');
        res.setHeader('Content-Type', document.mimeType);
        res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
        res.setHeader('Content-Length', String(buffer.length));
        return new StreamableFile(buffer);
    }

    @Delete(':id/documents/:docId')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Delete an employee document' })
    @ApiParam({ name: 'id', description: 'Employee UUID' })
    @ApiParam({ name: 'docId', description: 'Document UUID' })
    @ApiResponse({ status: 200, description: 'Document deleted' })
    remove(
        @Param('id', ParseUUIDPipe) id: string,
        @Param('docId', ParseUUIDPipe) docId: string,
        @CurrentUser('id') actorId: string,
    ) {
        return this.documents.removeDocument(id, docId, actorId);
    }
}
