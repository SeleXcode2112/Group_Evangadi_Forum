import { StatusCodes } from 'http-status-codes';
import { searchInDocumentService } from '../service/Rag.service.js';

/**
 * Controller for GET /api/rag/documents/:documentId/search
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export const searchInDocumentController = async (req, res, next) => {
  try {
    const { documentId } = req.params; // documentId is required parameter and it is a number
    const { query, k, threshold } = req.query; 
    const userId = req.user.id;

    const data = await searchInDocumentService({
      documentId: Number(documentId),
      userId,
      query,
      k,
      threshold,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Ranked chunk excerpts',
      data,
    });
  } catch (error) {
    next(error);
  }
};
