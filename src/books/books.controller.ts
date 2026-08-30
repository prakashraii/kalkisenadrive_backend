import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminAuth } from '../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../common/dto/pagination.dto';
import { CreateBookOrderDto, UpdateBookOrderDto, UpsertBookDto } from './dto/book.dto';
import { BooksService } from './books.service';

@ApiTags('admin-books')
@AdminAuth()
@Controller('admin')
export class BooksController {
  constructor(private readonly books: BooksService) {}

  @Get('books')
  listBooks(@Query() query: PaginationQueryDto) {
    return this.books.listBooks(query);
  }

  @Get('books/:id')
  getBook(@Param('id') id: string) {
    return this.books.getBook(id);
  }

  @Post('books')
  createBook(@Body() dto: UpsertBookDto) {
    return this.books.createBook(dto);
  }

  @Patch('books/:id')
  updateBook(@Param('id') id: string, @Body() dto: UpsertBookDto) {
    return this.books.updateBook(id, dto);
  }

  @Delete('books/:id')
  removeBook(@Param('id') id: string) {
    return this.books.removeBook(id);
  }

  @Get('book-orders')
  listOrders(@Query() query: PaginationQueryDto & { region?: string }) {
    return this.books.listOrders(query);
  }

  @Get('book-orders/:id')
  getOrder(@Param('id') id: string) {
    return this.books.getOrder(id);
  }

  @Post('book-orders')
  createOrder(@Body() dto: CreateBookOrderDto) {
    return this.books.createOrder(dto);
  }

  @Patch('book-orders/:id')
  updateOrder(@Param('id') id: string, @Body() dto: UpdateBookOrderDto) {
    return this.books.updateOrder(id, dto);
  }
}
